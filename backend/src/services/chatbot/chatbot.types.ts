import type { StatusTone } from "./language/lexicon.js";
const CHAT_INTENTS = [
  "SYMPTOM_TRIAGE",
  "DEPARTMENT_LIST",
  "DEPARTMENT_DETAIL",
  "PACKAGE_LIST",
  "PACKAGE_DETAIL",
  "DOCTOR_LIST",
  "AVAILABLE_SLOT_LOOKUP",
  "BOOKING_START",
  "BOOKING_FORM_HELP",
  "APPOINTMENT_LOOKUP",
  "ACCOUNT_LOOKUP",
  "APPOINTMENT_CANCEL",
  "APPOINTMENT_RESCHEDULE",
  "PAYMENT_GUIDE",
  "GENERAL_HOSPITAL_INFO",
  "UNKNOWN",
] as const;

const CHAT_STATES = [
  "IDLE",
  "ASKING_SYMPTOMS",
  "SUGGESTING_DEPARTMENT",
  "SUGGESTING_PACKAGE",
  "CHOOSING_DOCTOR",
  "CHOOSING_DATE",
  "CHOOSING_SLOT",
  "READY_TO_BOOK",
  "BOOKING_GUIDE",
  "EMERGENCY_CARE",
  "LOGIN_REQUIRED",
  "SHOWING_APPOINTMENTS",
  "SHOWING_ACCOUNT",
  "AWAITING_CONFIRMATION",
] as const;

export const SUGGESTED_ACTION_TYPES = [
  "ASK_MORE_INFO",
  "VIEW_DEPARTMENTS",
  "VIEW_DEPARTMENT",
  "VIEW_PACKAGES",
  "VIEW_PACKAGE",
  "VIEW_DOCTORS",
  "VIEW_DOCTOR",
  "VIEW_AVAILABLE_SLOTS",
  "CHANGE_DATE",
  "CHANGE_DOCTOR",
  "START_BOOKING",
  "LOOKUP_APPOINTMENT",
  "CONTACT_STAFF",
  // Mở thẳng một màn có trong từ điển (language/lexicon.ts); đường dẫn do máy chủ khai báo, không lấy từ AI.
  "OPEN_LIST",
  "EMERGENCY_ADVICE",
  "ASK_QUESTION",
  // Tài khoản người khám: đăng nhập để xem lịch của mình; chọn lịch cần hủy; xác nhận hoặc bỏ thao tác đang chờ.
  "LOGIN_REQUIRED",
  "SELECT_APPOINTMENT",
  "CONFIRM_CANCEL_APPOINTMENT",
  "DISMISS_PENDING_ACTION",
  // Quay lại luồng đặt lịch đang dở sau khi hỏi chuyện khác.
  "RESUME_BOOKING",
] as const;

const CHAT_NEXT_STEPS = [
  "ASK_SYMPTOM_DETAILS",
  "CHOOSE_DEPARTMENT",
  "CHOOSE_PACKAGE",
  "CHOOSE_DOCTOR",
  "CHOOSE_DATE",
  "CHOOSE_SLOT",
  "READY_TO_BOOK",
  "SHOW_BOOKING_GUIDE",
  "SHOW_PAYMENT_GUIDE",
  "EMERGENCY_CARE",
  "LOGIN",
  "CONFIRM_ACTION",
  "END",
] as const;

export type ChatIntent = typeof CHAT_INTENTS[number];
type ChatState = typeof CHAT_STATES[number];
type ChatNextStep = typeof CHAT_NEXT_STEPS[number];
export type SuggestedActionType = typeof SUGGESTED_ACTION_TYPES[number];
export type ChatbotResponseSource =
  | "SYSTEM"
  | "FAQ"
  | "AI"
  | "FALLBACK"
  | "EMERGENCY";

// Danh sách thao tác (ý định) duy nhất của chatbot; mô tả, ví dụ và handler của từng thao tác nằm ở intent/intent.spec.ts.
export const CHAT_OPERATIONS = [
  "GREETING",
  "ASK_CAPABILITIES",
  "RESET_FLOW",
  "OPEN_SCREEN",
  "ASK_INFORMATION",
  "ASK_POLICY",
  "SEARCH_DEPARTMENT",
  "SEARCH_DOCTOR",
  "SEARCH_PACKAGE",
  "SEARCH_SLOT",
  "START_BOOKING",
  "CHANGE_SELECTION",
  "LOOKUP_APPOINTMENT",
  "CANCEL_APPOINTMENT",
  "RESCHEDULE_APPOINTMENT",
  "LOOKUP_ACCOUNT",
  "UNKNOWN",
] as const;

export const CHAT_TIME_PERIODS = ["MORNING", "AFTERNOON", "EVENING"] as const;

export type ChatOperation = (typeof CHAT_OPERATIONS)[number];
export type ChatTimePeriod = (typeof CHAT_TIME_PERIODS)[number];
export type ChatServiceMode = "DOCTOR_ONLY" | "PACKAGE";

/** Chủ đề Kun vừa nói tới trong câu trả lời thông tin; để hiểu "bác sĩ này", "gói đó" ở câu hỏi kế tiếp. */
export type ChatFocus = {
  type: "doctor" | "department" | "package";
  id: string;
  name: string;
  departmentId?: string;
  /** Kun mới hỏi "ý Quý khách là ... phải không", chưa được xác nhận: chỉ dùng khi người dùng đồng ý, không tự điền. */
  asked?: boolean;
};

export type ChatBookingDraft = {
  departmentId?: string;
  departmentSlug?: string;
  packageId?: string;
  packageSlug?: string;
  serviceMode?: ChatServiceMode;
  doctorId?: string;
  date?: string;
  timeSlotId?: string;
  timePeriod?: ChatTimePeriod;
  /** Giờ người dùng muốn (HH:mm), dùng để tìm đúng giờ đó hoặc các giờ gần nhất. */
  preferredTime?: string;
  symptoms?: string[];
  bodyParts?: string[];
  symptomDuration?: string;
  symptomSeverity?: "MILD" | "MODERATE" | "SEVERE" | "UNKNOWN";
  associatedSymptoms?: string[];
  triageLastQuestion?: string;
  reason?: string;
  focus?: ChatFocus;
  /** Điều Kun vừa hỏi "Quý khách muốn ... phải không": người dùng đáp "đúng rồi" thì làm theo câu này. */
  askedQuestion?: string;
};

export type ChatAction = {
  type: string;
  label?: string;
  payload?: Record<string, unknown>;
};

export type SuggestedAction = {
  type: SuggestedActionType;
  label: string;
  payload: Record<string, unknown>;
};

/** Điểm đánh giá đang hiển thị công khai; chưa có đánh giá thì không gửi. */
export type ChatbotRating = { average: number; count: number };

type ChatbotResultItem =
  | {
      type: "department";
      id: string;
      name: string;
      slug?: string | null;
      description?: string | null;
      image?: string | null;
      doctorCount?: number;
      packageCount?: number;
      /** Phí khám thấp nhất trong các bác sĩ đang nhận lịch. */
      minFee?: number | null;
      rating?: ChatbotRating | null;
    }
  | {
      type: "package";
      id: string;
      name: string;
      slug?: string | null;
      departmentId?: string | null;
      departmentName?: string | null;
      summary?: string | null;
      image?: string | null;
      itemCount?: number;
      resultTime?: string | null;
      supportsInsurance?: boolean;
      finalPrice: number;
    }
  | {
      type: "doctor";
      id: string;
      fullName: string;
      title?: string | null;
      specialization?: string | null;
      slug?: string | null;
      avatar?: string | null;
      experience?: number | null;
      expertise?: string[];
      rating?: ChatbotRating | null;
      departmentId: string;
      departmentName: string;
      consultationFee: number;
    }
  | {
      type: "article";
      id: string;
      name: string;
      slug: string;
      category?: string | null;
      publishedAt?: string | null;
      reviewerName?: string | null;
      departmentName?: string | null;
      image?: string | null;
    }
  | {
      // Lịch hẹn của chính người đang đăng nhập; chỉ các trường cần hiển thị, không có thông tin hồ sơ người khám.
      type: "appointment";
      id: string;
      bookingCode: string;
      date: string;
      startTime: string;
      endTime: string;
      status: string;
      doctorName: string | null;
      departmentName: string | null;
      canCancel: boolean;
      /** Mốc cuối lịch còn là "sắp tới"; qua mốc thì thẻ hiện "Chưa ghi nhận đến khám". */
      activeUntil: string | null;
      cancelDeadline: string | null;
    }
  | {
      // Một mục trong tài khoản (hóa đơn, đơn thuốc...): client mở đúng màn chi tiết theo kind và id.
      type: "record";
      id: string;
      kind: "appointment" | "invoice" | "prescription" | "medical_record" | "notification";
      title: string;
      subtitle: string;
      /** Nhãn trạng thái và màu của thẻ; mục không có trạng thái thì bỏ trống. */
      statusLabel?: string;
      tone?: StatusTone;
    }
  | {
      type: "slot";
      id: string;
      doctorId: string;
      doctorName?: string;
      departmentId?: string;
      departmentName?: string;
      date: string;
      startTime: string;
      endTime: string;
      /** Thông tin để chọn bác sĩ; thiếu thì thẻ bỏ phần đó. */
      avatar?: string | null;
      experience?: number | null;
      rating?: ChatbotRating | null;
      /** Bỏ trống khi người khám đang chọn gói, vì khi đó trả theo giá gói. */
      consultationFee?: number;
    };

export type ChatbotResultGroup = {
  type: "departments" | "packages" | "doctors" | "slots" | "appointments" | "records" | "articles";
  title: string;
  description?: string;
  scopeLabel?: string;
  /** Độ dài chung của các khung giờ (phút); có thì thẻ chỉ ghi giờ bắt đầu, không thì ghi cả giờ kết thúc. */
  slotMinutes?: number;
  items: ChatbotResultItem[];
  total: number;
  limit: number;
  /** Nút xem đủ danh sách: nhãn ghi rõ nơi đến, `tab` hoặc `departmentId` là phần cần mở sẵn trên màn đó. */
  viewAll?: { label: string; tab?: string; departmentId?: string };
};
export type ChatbotRequestInput = {
  sessionId?: string;
  message: string;
  /** Chỉ dùng khi tạo phiên mới (máy chủ chưa có trạng thái); phiên đã có thì trạng thái máy chủ là chuẩn. */
  draft?: ChatBookingDraft;
  action?: ChatAction;
};

/** Người đang gửi tin, lấy từ token đã xác thực ở middleware; không bao giờ lấy từ nội dung tin nhắn hay body. */
export type ChatbotActor = { userId: string } | null;

import type { ChatbotSource } from "./rag/rag.types.js";

export type AIChatbotOutput = {
  reply: string;
  intent: ChatIntent;
  state: ChatState;
  nextStep: ChatNextStep;
  confidence: number;
  draft: ChatBookingDraft;
  results?: ChatbotResultGroup[];
  suggestedActions: SuggestedAction[];
  /** Nguồn tri thức mà câu trả lời dựa vào (chỉ có với câu trả lời từ kho tri thức). */
  sources?: ChatbotSource[];
  /** Thẻ thông tin có cấu trúc (giá, hạng mục, phí khám) lấy từ dữ liệu hiện hành, đi kèm câu trả lời về một gói khám hoặc bác sĩ. */
  facts?: ChatbotFactCard[];
};

/** Một thẻ thông tin: tiêu đề, các dòng nhãn-giá trị và một ghi chú ngắn (ví dụ vài hạng mục đầu của gói). */
export type ChatbotFactCard = {
  kind: "package" | "doctor";
  id: string;
  title: string;
  rows: { label: string; value: string }[];
  note?: string;
};

/** Các lựa chọn đang giữ trong bản nháp đặt lịch, kèm tên để hiển thị. */
export type ChatbotDraftSummary = {
  department?: { id: string; name: string };
  package?: { id: string; name: string; price: number };
  doctor?: { id: string; name: string; departmentName: string; fee: number };
  slot?: { id: string; date: string; startTime: string; endTime: string };
  date?: string;
};

export type ChatbotResponse = AIChatbotOutput & {
  /** Phiên bản hợp đồng phản hồi; web và mobile đọc cùng một dạng. */
  contractVersion: 2;
  /** Mã vết của lượt này, để đối chiếu nhật ký khi hỗ trợ (không chứa thông tin cá nhân). */
  traceId: string;
  sessionId: string;
  /** Thao tác đang chờ xác nhận (chỉ loại và hạn; mã xác nhận nằm trong nút). */
  pendingAction?: { type: "CANCEL_APPOINTMENT"; expiresAt: string } | null;
  source: ChatbotResponseSource;
  draftSummary?: ChatbotDraftSummary;
  /** Mã bản ghi nhật ký của câu trả lời này, để người dùng gửi phản hồi hữu ích / chưa đúng; vắng khi không ghi được nhật ký. */
  messageId?: string;
};
