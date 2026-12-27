import { z } from "zod";

export const updateDashboardChatbotSettingsSchema = z.object({
  isActive: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  fallbackEnabled: z.boolean().optional(),
  faqEnabled: z.boolean().optional(),
  model: z.string().trim().min(1, "Vui lòng nhập tên mô hình").optional(),
  maxSuggestedActions: z
    .number()
    .int("Số nút gợi ý phải là số nguyên")
    .min(1, "Tối thiểu 1 nút gợi ý")
    .max(6, "Tối đa 6 nút gợi ý")
    .optional(),
  sessionExpiresDays: z
    .number()
    .int("Số ngày hết hạn phải là số nguyên")
    .min(1, "Tối thiểu 1 ngày")
    .max(30, "Tối đa 30 ngày")
    .optional(),
});

/** Quản trị xử lý một câu Kun trả lời chưa ổn; null là mở lại. */
export const resolveChatbotLogSchema = z.object({ resolution: z.enum(["ANSWERED", "RULE", "NO_ACTION"]).nullable() });
