import type { DashboardFAQ, FAQContent } from "@/lib/types";

// Câu hỏi đáp: một nguồn cho trang Hỏi đáp và trợ lý Kun. Nội dung sửa xong phải được duyệt, trong lúc chờ thì bản cũ vẫn được dùng.

export const faqCategoryLabels: Record<string, string> = {
  booking: "Đặt lịch",
  payment: "Thanh toán",
  doctor: "Bác sĩ",
  insurance: "Bảo hiểm",
  general: "Thông tin chung",
};

export type FAQStage = "WAITING" | "RETURNED" | "ACTIVE" | "OFF";

export const FAQ_STAGE: Record<FAQStage, { label: string; tone: "warn" | "bad" | "good" | "neutral" }> = {
  WAITING: { label: "Chờ duyệt", tone: "warn" },
  RETURNED: { label: "Bị trả lại", tone: "bad" },
  ACTIVE: { label: "Đang dùng", tone: "good" },
  OFF: { label: "Ngừng dùng", tone: "neutral" },
};

export const getFAQStage = (faq: DashboardFAQ): FAQStage => {
  if (faq.pending) return faq.pending.returned ? "RETURNED" : "WAITING";
  return faq.isActive ? "ACTIVE" : "OFF";
};

/** Cùng quy tắc với máy chủ: bản đang dùng hoặc bản mới nói về bệnh, thuốc thì bác sĩ duyệt. */
export const faqNeedsDoctor = (faq: DashboardFAQ) => faq.isMedical || Boolean(faq.pending?.isMedical);

export const parseKeywords = (value: string) => Array.from(new Set(value.split(",").map((item) => item.trim()).filter(Boolean)));

/** Những phần khác nhau giữa bản đang dùng và bản chờ duyệt, để người duyệt nhìn đúng chỗ đổi. */
export const getFAQChanges = (current: FAQContent | null, next: FAQContent) => {
  const rows = [
    { label: "Câu hỏi", from: current?.question ?? "", to: next.question },
    { label: "Câu trả lời", from: current?.answer ?? "", to: next.answer },
    { label: "Nhóm", from: current ? faqCategoryName(current.category) : "", to: faqCategoryName(next.category) },
    { label: "Từ khóa", from: current?.keywords.join(", ") ?? "", to: next.keywords.join(", ") },
    { label: "Nói về bệnh hoặc thuốc", from: current ? (current.isMedical ? "Có" : "Không") : "", to: next.isMedical ? "Có" : "Không" },
  ];
  return rows.filter((row) => row.from !== row.to);
};

export const faqCategoryName = (category: string | null) => (category ? (faqCategoryLabels[category] ?? category) : "Chưa phân nhóm");
