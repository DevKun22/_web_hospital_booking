import { AppError } from "../../utils/appError.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { getRuntimeConfig } from "../../config/runtimeConfig.js";
import { configurationChanges, type AuditContext } from "../../utils/configurationAudit.js";
import { runWithConflictRetry } from "../../utils/serializableRetry.js";
import AuditLogService from "../auditLog.service.js";

const CHATBOT_RUNTIME_SETTING_KEY = "chatbot_runtime";

type ChatbotRuntimeSettings = {
  aiEnabled: boolean;
  fallbackEnabled: boolean;
  faqEnabled: boolean;
  model: string;
  maxSuggestedActions: number;
  sessionExpiresDays: number;
};

const DEFAULT_CHATBOT_RUNTIME_SETTINGS: ChatbotRuntimeSettings = {
  aiEnabled: true,
  fallbackEnabled: true,
  faqEnabled: true,
  model: "gemini-flash-lite-latest",
  maxSuggestedActions: 4,
  sessionExpiresDays: 7,
};

// Nhãn dùng trong nhật ký, trùng với nhãn trên trang cấu hình.
const SETTING_FIELDS: Record<keyof ChatbotRuntimeSettings | "isActive", { label: string; unit?: string }> = {
  isActive: { label: "Bật trợ lý Kun" },
  aiEnabled: { label: "Bật trả lời bằng AI" },
  faqEnabled: { label: "Bật kho tri thức" },
  fallbackEnabled: { label: "Bật câu trả lời dự phòng" },
  model: { label: "Mô hình trả lời" },
  maxSuggestedActions: { label: "Số hành động gợi ý", unit: "gợi ý" },
  sessionExpiresDays: { label: "Thời hạn phiên trò chuyện", unit: "ngày" },
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const readBoolean = (
  value: Record<string, unknown>,
  key: keyof ChatbotRuntimeSettings,
  fallback: boolean,
) => (typeof value[key] === "boolean" ? value[key] : fallback);

const readString = (
  value: Record<string, unknown>,
  key: keyof ChatbotRuntimeSettings,
  fallback: string,
) => (typeof value[key] === "string" && value[key].trim() ? value[key].trim() : fallback);

const readNumber = (
  value: Record<string, unknown>,
  key: keyof ChatbotRuntimeSettings,
  fallback: number,
  options: { min: number; max: number },
) => {
  const raw = value[key];
  const number = typeof raw === "number" && Number.isFinite(raw) ? raw : fallback;

  return Math.min(Math.max(Math.trunc(number), options.min), options.max);
};

const normalizeRuntimeSettings = (value: unknown): ChatbotRuntimeSettings => {
  const source = isObject(value) ? value : {};

  return {
    aiEnabled: readBoolean(source, "aiEnabled", DEFAULT_CHATBOT_RUNTIME_SETTINGS.aiEnabled),
    fallbackEnabled: readBoolean(
      source,
      "fallbackEnabled",
      DEFAULT_CHATBOT_RUNTIME_SETTINGS.fallbackEnabled,
    ),
    faqEnabled: readBoolean(source, "faqEnabled", DEFAULT_CHATBOT_RUNTIME_SETTINGS.faqEnabled),
    model: readString(source, "model", DEFAULT_CHATBOT_RUNTIME_SETTINGS.model),
    maxSuggestedActions: readNumber(
      source,
      "maxSuggestedActions",
      DEFAULT_CHATBOT_RUNTIME_SETTINGS.maxSuggestedActions,
      { min: 1, max: 6 },
    ),
    sessionExpiresDays: readNumber(
      source,
      "sessionExpiresDays",
      DEFAULT_CHATBOT_RUNTIME_SETTINGS.sessionExpiresDays,
      { min: 1, max: 30 },
    ),
  };
};

const toPrismaJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

type UpdateRuntimeSettingsInput = Partial<ChatbotRuntimeSettings> & {
  isActive?: boolean;
};

type RuntimeSettingsRecord = {
  id: string;
  key: string;
  value: ChatbotRuntimeSettings;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const settingsCacheTtlMs = getRuntimeConfig().chatbot.settingsCacheTtlMs;

let runtimeSettingsCache: { expiresAt: number; data: RuntimeSettingsRecord } | null = null;

const cloneRuntimeSettings = (setting: RuntimeSettingsRecord): RuntimeSettingsRecord => ({
  ...setting,
  value: { ...setting.value },
});

const readRuntimeSettingsCache = () => {
  if (!settingsCacheTtlMs || !runtimeSettingsCache) return null;
  if (runtimeSettingsCache.expiresAt <= Date.now()) {
    runtimeSettingsCache = null;
    return null;
  }

  return cloneRuntimeSettings(runtimeSettingsCache.data);
};

const writeRuntimeSettingsCache = (setting: RuntimeSettingsRecord) => {
  if (!settingsCacheTtlMs) return;
  runtimeSettingsCache = {
    expiresAt: Date.now() + settingsCacheTtlMs,
    data: cloneRuntimeSettings(setting),
  };
};

const clearRuntimeSettingsCache = () => {
  runtimeSettingsCache = null;
};

class ChatbotSettingsService {
  async getRuntimeSettings() {
    const cached = readRuntimeSettingsCache();
    if (cached) return cached;

    const select = {
      id: true,
      key: true,
      value: true,
      description: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    } satisfies Prisma.AppSettingSelect;

    const existing = await prisma.appSetting.findUnique({
      where: { scope_key: { scope: "CHATBOT", key: CHATBOT_RUNTIME_SETTING_KEY } },
      select,
    });

    const setting =
      existing ||
      (await prisma.appSetting.create({
        data: {
          scope: "CHATBOT",
          key: CHATBOT_RUNTIME_SETTING_KEY,
          value: toPrismaJson(DEFAULT_CHATBOT_RUNTIME_SETTINGS),
          description: "Runtime settings for chatbot AI, FAQ, fallback and session behavior",
          isActive: true,
        },
        select,
      }));

    const normalized = {
      ...setting,
      value: normalizeRuntimeSettings(setting.value),
    };
    writeRuntimeSettingsCache(normalized);
    return normalized;
  }

  /** Đưa các tham số của lần sửa gần nhất về giá trị trước đó, theo nhật ký. Bấm lần nữa thì quay lại giá trị vừa bỏ. */
  async undoLastChange(context: AuditContext) {
    const last = await prisma.auditLog.findFirst({
      where: { action: "SYSTEM_CONFIGURATION_UPDATED", targetType: "APP_SETTING", targetId: CHATBOT_RUNTIME_SETTING_KEY },
      orderBy: { createdAt: "desc" },
      select: { meta: true },
    });
    const changes = (last?.meta as { changes?: { key: string; from: unknown }[] } | null)?.changes;
    if (!changes?.length) throw new AppError("Chưa có lần sửa nào để khôi phục", 409);
    return this.updateRuntimeSettings(Object.fromEntries(changes.map(({ key, from }) => [key, from])) as UpdateRuntimeSettingsInput, context);
  }

  async updateRuntimeSettings(input: UpdateRuntimeSettingsInput, context: AuditContext) {
    await this.getRuntimeSettings();
    const { isActive, ...runtimeInput } = input;
    const where = { scope_key: { scope: "CHATBOT" as const, key: CHATBOT_RUNTIME_SETTING_KEY } };

    // Đọc lại ngay lúc ghi: hai người lưu cùng lúc không đè mất phần của nhau, và nhật ký ghi đúng giá trị cũ.
    const setting = await runWithConflictRetry(() => prisma.$transaction(async (tx) => {
      const current = await tx.appSetting.findUniqueOrThrow({ where });
      const before = normalizeRuntimeSettings(current.value);
      const after = normalizeRuntimeSettings({ ...before, ...runtimeInput });
      const active = isActive ?? current.isActive;
      const changes = configurationChanges(SETTING_FIELDS, { ...before, isActive: current.isActive }, { ...after, isActive: active });
      const saved = await tx.appSetting.update({
        where,
        data: { value: toPrismaJson(after), isActive: active },
        select: {
          id: true,
          key: true,
          value: true,
          description: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      if (changes.length) await AuditLogService.record({
        ...context,
        action: "SYSTEM_CONFIGURATION_UPDATED",
        targetType: "APP_SETTING",
        targetId: CHATBOT_RUNTIME_SETTING_KEY,
        meta: { changes },
      }, tx);
      return saved;
    }, { isolationLevel: "Serializable" }));

    const normalized = {
      ...setting,
      value: normalizeRuntimeSettings(setting.value),
    };
    clearRuntimeSettingsCache();
    writeRuntimeSettingsCache(normalized);
    return normalized;
  }
}

export default new ChatbotSettingsService();
