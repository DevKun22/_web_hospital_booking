import type { Prisma } from "../../generated/prisma/client.js";

// Câu nào của Kun cần người xem lại, và nghi sai ở bước nào. Chỉ dùng dữ liệu đã lưu trong nhật ký, không gọi AI.
export const REVIEW_VIEWS = ["todo", "disliked", "no_information", "ai_error", "rule", "resolved", "all"] as const;
export type ReviewView = (typeof REVIEW_VIEWS)[number];

const AI_FAILED = { trace: { path: ["aiCalls"], array_contains: [{ ok: false }] } } satisfies Prisma.ChatbotLogWhereInput;

export const reviewWhere = (view: ReviewView): Prisma.ChatbotLogWhereInput => {
  switch (view) {
    case "todo":
      return { resolvedAt: null, OR: [{ feedback: "NOT_HELPFUL" }, { noInformation: true }, AI_FAILED] };
    case "disliked":
      return { resolvedAt: null, feedback: "NOT_HELPFUL" };
    case "no_information":
      return { resolvedAt: null, noInformation: true };
    case "ai_error":
      return { resolvedAt: null, ...AI_FAILED };
    // Lỗi hiểu câu phải sửa trong mã: gom riêng để đưa cho người lập trình.
    case "rule":
      return { resolution: "RULE" };
    case "resolved":
      return { resolvedAt: { not: null } };
    default:
      return {};
  }
};

export type ReviewCause = "MISSING_INFO" | "WRONG_INFO" | "MISUNDERSTOOD" | "AI_ERROR" | "OFF_ANSWER";

type ReviewedLog = { feedback: string | null; feedbackReason: string | null; noInformation: boolean; sourceIds: string[]; trace: Prisma.JsonValue };

const aiFailed = (trace: Prisma.JsonValue) => {
  const calls = trace && typeof trace === "object" && !Array.isArray(trace) ? trace.aiCalls : null;
  return Array.isArray(calls) && calls.some((call) => Boolean(call) && typeof call === "object" && !Array.isArray(call) && call!.ok === false);
};

/** Nguyên nhân nghi ngờ; null khi câu không có dấu hiệu gì cần xem. Lý do người dùng tự chọn được tin trước. */
export const causeOf = (log: ReviewedLog): ReviewCause | null => {
  if (log.feedbackReason === "WRONG_INFO") return "WRONG_INFO";
  if (log.feedbackReason === "NOT_MY_INTENT") return "MISUNDERSTOOD";
  if (log.feedbackReason === "MISSING_INFO") return "MISSING_INFO";
  if (aiFailed(log.trace)) return "AI_ERROR";
  if (log.noInformation) return "MISSING_INFO";
  if (log.feedback === "NOT_HELPFUL") return log.sourceIds.length ? "OFF_ANSWER" : "MISUNDERSTOOD";
  return null;
};
