import type { ChatbotLog, ChatbotReviewView } from "@/lib/types";

// Chữ hiển thị của trang quản trị Kun: nhóm câu cần xem, nguyên nhân máy chủ suy ra, lý do người dùng chọn và nơi sửa từng nguồn.

export const REVIEW_VIEWS: { id: ChatbotReviewView; label: string }[] = [
  { id: "todo", label: "Cần xử lý" },
  { id: "disliked", label: "Bị chê" },
  { id: "no_information", label: "Chưa có thông tin" },
  { id: "ai_error", label: "AI lỗi" },
  { id: "rule", label: "Chờ sửa quy tắc" },
  { id: "resolved", label: "Đã xử lý" },
  { id: "all", label: "Tất cả" },
];

/** Nghi sai ở đâu và nên làm gì. */
export const CAUSES: Record<NonNullable<ChatbotLog["cause"]>, { label: string; advice: string }> = {
  MISSING_INFO: { label: "Thiếu thông tin", advice: "Kho tri thức chưa có nội dung này. Soạn một câu trả lời để lần sau Kun trả lời được." },
  WRONG_INFO: { label: "Sai thông tin", advice: "Nội dung nguồn có thể đã cũ hoặc sai. Mở nguồn bên dưới và sửa tại đó, Kun sẽ dùng bản mới." },
  MISUNDERSTOOD: { label: "Hiểu nhầm câu hỏi", advice: "Kun hiểu sai ý người hỏi. Lỗi này phải sửa trong quy tắc của Kun, hãy báo cho người lập trình." },
  AI_ERROR: { label: "AI không phản hồi", advice: "Lúc đó dịch vụ AI lỗi hoặc hết lượt nên Kun dùng câu dự phòng. Thường không cần sửa nội dung." },
  OFF_ANSWER: { label: "Trả lời chưa đúng ý", advice: "Kun có nguồn nhưng câu trả lời chưa hợp. Xem lại nguồn, hoặc soạn một câu trả lời đúng ý hơn." },
};

export const FEEDBACK_REASONS = [
  { value: "WRONG_INFO", label: "Sai thông tin" },
  { value: "NOT_MY_INTENT", label: "Không đúng ý tôi" },
  { value: "MISSING_INFO", label: "Thiếu thông tin" },
] as const;

export type FeedbackReason = (typeof FEEDBACK_REASONS)[number]["value"];

export const feedbackReasonLabel = (value: string | null) => FEEDBACK_REASONS.find((item) => item.value === value)?.label;

export const RESOLUTION_LABEL: Record<NonNullable<ChatbotLog["resolution"]>, string> = {
  ANSWERED: "Đã soạn câu trả lời",
  RULE: "Chờ sửa quy tắc",
  NO_ACTION: "Không cần sửa",
};

/** Các nguồn của kho tri thức: đơn vị đếm và nơi sửa. */
export const KNOWLEDGE_SOURCES: { type: string; label: string; unit: string; editLabel: string; href: string }[] = [
  { type: "FAQ", label: "Hỏi đáp", unit: "câu", editLabel: "Câu hỏi thường gặp", href: "/dashboard/site-settings?tab=faqs" },
  { type: "DEPARTMENT", label: "Chuyên khoa", unit: "khoa", editLabel: "Chuyên khoa", href: "/dashboard/departments" },
  { type: "DOCTOR", label: "Bác sĩ", unit: "bác sĩ", editLabel: "Bác sĩ", href: "/dashboard/doctors" },
  { type: "PACKAGE", label: "Gói khám", unit: "gói", editLabel: "Gói khám", href: "/dashboard/packages" },
  { type: "ARTICLE", label: "Bài viết đã xuất bản", unit: "bài", editLabel: "Kiến thức sức khỏe", href: "/dashboard/articles" },
  { type: "POLICY", label: "Quy định đặt lịch", unit: "mục", editLabel: "Cấu hình hệ thống", href: "/dashboard/system-configuration" },
  { type: "SITE", label: "Thông tin liên hệ", unit: "mục", editLabel: "Cài đặt trang", href: "/dashboard/site-settings" },
  { type: "LEGAL", label: "Điều khoản và chính sách", unit: "trang", editLabel: "Điều khoản", href: "/dashboard/legal" },
];
