import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { runWithConflictRetry } from "../utils/serializableRetry.js";
import { configurationChanges, type AuditContext } from "../utils/configurationAudit.js";
import { findPolicyConflict, getPolicyDefaults, POLICY_LIMITS, type Policy, type PolicyKey } from "../config/configurationPolicy.js";
import AuditLogService from "./auditLog.service.js";

const POLICY_KEY = "policy";
const CACHE_TTL_MS = 15_000;
const where = { scope_key: { scope: "SITE" as const, key: POLICY_KEY } };

const isValid = (key: PolicyKey, value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= POLICY_LIMITS[key].min &&
  value <= POLICY_LIMITS[key].max;

const resolvePolicy = (
  stored: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Policy => {
  const policy = getPolicyDefaults(env);
  if (stored && typeof stored === "object" && !Array.isArray(stored)) {
    for (const key of Object.keys(POLICY_LIMITS) as PolicyKey[]) {
      const value = (stored as Record<string, unknown>)[key];
      if (isValid(key, value)) policy[key] = value;
    }
  }
  return policy;
};

let cache: { policy: Policy; expiresAt: number } | null = null;
let revision = 0;

class PolicyService {
  invalidate() {
    revision += 1;
    cache = null;
  }

  async get(): Promise<Policy> {
    if (cache && cache.expiresAt > Date.now()) return cache.policy;
    const readRevision = revision;

    const setting = await prisma.appSetting.findUnique({
      where,
      select: { value: true, isActive: true },
    });
    const policy = resolvePolicy(setting?.isActive ? setting.value : undefined);
    if (readRevision !== revision) return this.get();
    cache = { policy, expiresAt: Date.now() + CACHE_TTL_MS };
    return policy;
  }

  async update(input: Partial<Policy>, context?: AuditContext) {
    for (const [key, value] of Object.entries(input)) {
      if (!(key in POLICY_LIMITS)) {
        throw new AppError(`Tham số không tồn tại: ${key}`, 400, "POLICY_UNKNOWN_KEY");
      }
      if (!isValid(key as PolicyKey, value)) {
        const { min, max } = POLICY_LIMITS[key as PolicyKey];
        throw new AppError(
          `${key} phải là số nguyên từ ${min} đến ${max}`,
          400,
          "POLICY_OUT_OF_RANGE",
        );
      }
    }

    if (!Object.keys(input).length) return this.get();

    await runWithConflictRetry(() => prisma.$transaction(async (tx) => {
      const existing = await tx.appSetting.findUnique({ where });
      const stored = existing?.isActive && existing.value && typeof existing.value === "object" && !Array.isArray(existing.value)
        ? existing.value
        : {};
      const value: Prisma.InputJsonValue = { ...stored, ...input };
      const before = resolvePolicy(stored);
      const after = resolvePolicy(value);
      const conflict = findPolicyConflict(after, Object.keys(input));
      if (conflict) throw new AppError(conflict.message, 400, "POLICY_CONFLICT");
      await tx.appSetting.upsert({
        where,
        create: { scope: "SITE", key: POLICY_KEY, value, description: "Tham số cấu hình hệ thống" },
        update: { value, isActive: true },
      });
      if (context) await AuditLogService.record({
        ...context,
        action: "SYSTEM_CONFIGURATION_UPDATED",
        targetType: "APP_SETTING",
        targetId: POLICY_KEY,
        meta: { changes: configurationChanges(POLICY_LIMITS, before, after) },
      }, tx);
    }, { isolationLevel: "Serializable" }));
    this.invalidate();
    return this.get();
  }

  async reset(context?: AuditContext) {
    await runWithConflictRetry(() => prisma.$transaction(async (tx) => {
      const existing = await tx.appSetting.findUnique({ where });
      await tx.appSetting.deleteMany({ where: { scope: "SITE", key: POLICY_KEY } });
      if (context) await AuditLogService.record({
        ...context,
        action: "SYSTEM_CONFIGURATION_RESET",
        targetType: "APP_SETTING",
        targetId: POLICY_KEY,
        meta: { changes: configurationChanges(POLICY_LIMITS, resolvePolicy(existing?.isActive ? existing.value : undefined), getPolicyDefaults()) },
      }, tx);
    }, { isolationLevel: "Serializable" }));
    this.invalidate();
    return this.get();
  }
}

export default new PolicyService();
