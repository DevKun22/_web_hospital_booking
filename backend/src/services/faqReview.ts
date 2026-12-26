import type { Prisma } from "../../generated/prisma/client.js";

// Phần nội dung của câu hỏi đáp phải qua duyệt. Thứ tự hiển thị và công tắc bật/tắt thì không: đổi là áp dụng ngay.
export type FAQContent = { question: string; answer: string; category: string | null; keywords: string[]; isMedical: boolean };

export type FAQPending = FAQContent & {
  submittedAt: string;
  submittedById: string;
  submittedByName: string;
  /** Câu trò chuyện đã dẫn tới việc soạn. */
  logId?: string;
  /** Người duyệt trả lại kèm lý do; soạn lại thì mất. */
  returned?: { reason: string; byName: string };
};

const CONTENT_KEYS = ["question", "answer", "category", "keywords", "isMedical"] as const;

export const contentOf = (faq: FAQContent): FAQContent => ({
  question: faq.question,
  answer: faq.answer,
  category: faq.category,
  keywords: faq.keywords,
  isMedical: faq.isMedical,
});

export const readPending = (value: Prisma.JsonValue): FAQPending | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as unknown as FAQPending) : null;

export const sameContent = (a: FAQContent, b: FAQContent) => CONTENT_KEYS.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));

/** Bác sĩ phải duyệt khi bản đang dùng hoặc bản mới nói về bệnh, thuốc: bỏ dấu "chuyên môn" không lách được. */
export const needsDoctor = (current: { isMedical: boolean }, pending: { isMedical: boolean } | null) => current.isMedical || Boolean(pending?.isMedical);
