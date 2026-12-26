import { getVietnamDateInput } from "@/lib/date";
import type { FeedbackReason } from "@/lib/kun-review";
import type {
  ChatBookingDraft,
  ChatbotSource,
  ChatbotDraftSummary,
  ChatbotResultGroup,
  ChatbotSuggestedAction,
} from "@/lib/types";

// Phần logic thuần của khung trợ lý Kun (không có React): nhãn, tiến trình đặt lịch, đường dẫn sang trang đặt lịch.

export type ChatMessageRole = "user" | "assistant" | "system" | "alert";

/** Loại tin đặc biệt của Kun, quyết định cách hiện: chưa có thông tin, Kun tạm nghỉ, nhắn quá nhanh, mất mạng, lỗi khác. */
export type ChatMessageKind = "no-info" | "offline" | "rate-limited" | "network" | "error";

export type ChatWidgetMessage = {
  id: string;
  role: ChatMessageRole;
  content: string;
  /** Lúc tin hiện ra (ISO); lời chào có sẵn thì không có. */
  sentAt?: string;
  results?: ChatbotResultGroup[];
  sources?: ChatbotSource[];
  /** Gợi ý bước tiếp theo đi kèm câu trả lời này; chỉ tin mới nhất hiện cho bấm. */
  actions?: ChatbotSuggestedAction[];
  kind?: ChatMessageKind;
  /** Mã câu trả lời phía máy chủ; có thì người dùng gửi được phản hồi hữu ích / chưa đúng. */
  messageId?: string;
  feedback?: "HELPFUL" | "NOT_HELPFUL";
  /** Đã chọn lý do hoặc bỏ qua: không hỏi nữa. */
  feedbackReason?: FeedbackReason;
  /** Lời nhắc việc đang chờ Kun tự gửi lúc mở khung; khi chưa trò chuyện thì nằm trong màn mở. */
  isOverview?: boolean;
  /** Tin lỗi gửi: hiện nút "Thử lại". */
  retryable?: boolean;
};

/** "00:21" cho tin hôm nay, "00:21 26/12" cho tin ngày khác; theo giờ Việt Nam. */
export const formatMessageTime = (sentAt: string, now = new Date()) => {
  const at = new Date(sentAt);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", ...options }).format(at);
  const time = part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return getVietnamDateInput(at) === getVietnamDateInput(now) ? time : `${time} ${part({ day: "2-digit" })}/${part({ month: "2-digit" })}`;
};

// ---- Màn mở: khi chưa trò chuyện ----

type HomeTile = ChatbotSuggestedAction & { icon: "department" | "doctor" | "package" | "slot" | "invoice" | "prescription" | "record" };

const ask = (label: string, question = label): ChatbotSuggestedAction => ({ type: "ASK_QUESTION", label, payload: { question } });
const CAPABILITIES = ask("Bạn làm được gì?");

/** Lối vào nhanh ở màn mở: khách tìm nơi khám, người đã đăng nhập xem việc của mình trước. */
export const HOME_ACTIONS: Record<"guest" | "account", { tiles: HomeTile[]; chips: ChatbotSuggestedAction[] }> = {
  guest: {
    tiles: [
      { type: "VIEW_DEPARTMENTS", label: "Tìm khoa theo triệu chứng", payload: {}, icon: "department" },
      { type: "VIEW_DOCTORS", label: "Tìm bác sĩ", payload: {}, icon: "doctor" },
      { type: "VIEW_PACKAGES", label: "Gói khám và giá", payload: {}, icon: "package" },
      { type: "START_BOOKING", label: "Xem giờ trống", payload: { browseSlots: true }, icon: "slot" },
    ],
    chips: [CAPABILITIES, ask("Khám cho trẻ em", "Khám cho trẻ em thì nên chọn chuyên khoa nào?")],
  },
  account: {
    tiles: [
      { ...ask("Hóa đơn"), icon: "invoice" },
      { ...ask("Đơn thuốc"), icon: "prescription" },
      { ...ask("Kết quả khám"), icon: "record" },
      { type: "VIEW_DEPARTMENTS", label: "Tìm khoa", payload: {}, icon: "department" },
    ],
    chips: [CAPABILITIES, ask("Lịch hẹn")],
  },
};

/** Tiêu đề màn mở: nói ngay có bao nhiêu việc đang chờ. */
export const getHomeTitle = (overview?: ChatWidgetMessage) => {
  const waiting = (overview?.results ?? []).reduce((sum, group) => sum + group.total, 0);
  return waiting ? `Chào Quý khách, có ${waiting} việc đang chờ` : "Kun giúp gì cho Quý khách?";
};

/** Chưa trò chuyện: mới có lời chào, thêm nhiều nhất là lời nhắc việc lúc mở khung. */
export const isChatHome = (messages: ChatWidgetMessage[]) =>
  messages[0]?.id === "welcome" && (messages.length === 1 || (messages.length === 2 && Boolean(messages[1].isOverview)));

// ---- Chờ phản hồi: lời nhắn thân thiện theo việc Kun đang làm ----

const actionLoadingText: Record<string, string> = {
  VIEW_DEPARTMENT: "Kun đang xem chuyên khoa này giúp Quý khách…",
  SELECT_DEPARTMENT: "Kun đang xem chuyên khoa này giúp Quý khách…",
  VIEW_PACKAGE: "Kun đang mở gói khám cho Quý khách…",
  SELECT_PACKAGE: "Kun đang mở gói khám cho Quý khách…",
  VIEW_DOCTOR: "Kun đang tìm lịch trống của bác sĩ…",
  SELECT_DOCTOR: "Kun đang tìm lịch trống của bác sĩ…",
  VIEW_AVAILABLE_SLOTS: "Kun đang ghi nhận giờ Quý khách chọn…",
  SELECT_SLOT: "Kun đang chuẩn bị lịch cho Quý khách…",
  CHANGE_DOCTOR: "Kun đang tìm bác sĩ khác…",
  CLEAR_SELECTION: "Kun đang cập nhật lựa chọn của Quý khách…",
  SUMMARIZE_ARTICLE: "Kun đang đọc và tóm tắt bài viết…",
};

/** Nút ở trang bài viết: nhờ Kun tóm tắt đúng bài đang đọc. */
export const buildSummarizeArticleAction = (slug: string): ChatbotSuggestedAction => ({
  type: "SUMMARIZE_ARTICLE",
  label: "Tóm tắt bài viết này giúp mình",
  payload: { articleSlug: slug },
});

export const getLoadingText = (action?: ChatbotSuggestedAction) =>
  action ? actionLoadingText[action.type] || "Kun đang xử lý lựa chọn của Quý khách…" : "Kun đang suy nghĩ…";

/** Sau vài giây vẫn chưa có phản hồi thì nói thật là đang lâu, để người dùng không tưởng bị treo. */
export const SLOW_LOADING_TEXT = "Kun vẫn đang tìm, Quý khách chờ thêm chút nhé…";

export const getInputPlaceholder = (action?: ChatbotSuggestedAction) => {
  if (action?.type === "CHANGE_DATE") return "Nhập ngày khám";
  if (action?.type === "CHANGE_DOCTOR") return "Nhập tên bác sĩ hoặc chuyên khoa";
  return "Hỏi Kun…";
};

// ---- Tiến trình đặt lịch ----

export type ClearableField = "department" | "package" | "doctor" | "slot";

export type BookingStep = { key: "department" | "doctor" | "slot" | "confirm"; label: string; done: boolean };

/** Bốn bước đặt lịch; bước đang làm là bước đầu tiên chưa xong. Chưa chọn gì thì chưa có tiến trình để hiện. */
export const getBookingProgress = (summary?: ChatbotDraftSummary) => {
  if (!summary || (!summary.department && !summary.package && !summary.doctor && !summary.slot)) return null;
  const steps: BookingStep[] = [
    { key: "department", label: "Khoa", done: Boolean(summary.department || summary.doctor) },
    { key: "doctor", label: "Bác sĩ", done: Boolean(summary.doctor) },
    { key: "slot", label: "Giờ khám", done: Boolean(summary.slot) },
    { key: "confirm", label: "Xác nhận", done: false },
  ];
  const activeIndex = steps.findIndex((step) => !step.done);
  return { steps, activeIndex: activeIndex === -1 ? steps.length - 1 : activeIndex };
};

export const formatChatbotDate = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};

/** Ngày theo giờ Việt Nam (máy chủ trả ISO UTC, ngày duyệt buổi sáng không được lùi về hôm trước). */
export const formatReviewDate = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
};

/** Dòng kiểm chứng dưới nguồn: "Duyệt bởi X · cập nhật 12/11/2026"; nguồn không có ngày thì không có dòng này. */
export const getSourceReviewLine = (source: Pick<ChatbotSource, "reviewedBy" | "updatedAt">) => {
  const date = source.updatedAt ? formatReviewDate(source.updatedAt) : null;
  if (!date) return null;
  const reviewer = source.reviewedBy?.trim();
  return reviewer ? `Duyệt bởi ${reviewer} · cập nhật ${date}` : `Cập nhật ${date}`;
};

/** Các lựa chọn có thể bỏ, theo thứ tự hiện, kèm nhãn cho nút xóa. */
export const getSelectionChips = (summary?: ChatbotDraftSummary) => {
  if (!summary) return [];
  const chips: { field: ClearableField; label: string }[] = [];
  if (summary.department) chips.push({ field: "department", label: summary.department.name });
  if (summary.package) chips.push({ field: "package", label: summary.package.name });
  if (summary.doctor) chips.push({ field: "doctor", label: summary.doctor.name });
  if (summary.slot) {
    chips.push({ field: "slot", label: `${summary.slot.startTime}, ${formatChatbotDate(summary.slot.date)}` });
  }
  return chips;
};

// ---- Gợi ý nhanh ----

const MAX_QUICK_REPLIES = 4;
/** Nút gợi ý trùng với thẻ kết quả đang hiện (chọn khoa, gói, bác sĩ, giờ) thì bỏ: thẻ đã là nơi chọn. */
const RESULT_ACTION: Record<ChatbotResultGroup["type"], string> = {
  departments: "VIEW_DEPARTMENT",
  packages: "VIEW_PACKAGE",
  doctors: "VIEW_DOCTOR",
  slots: "VIEW_AVAILABLE_SLOTS",
  // Thẻ lịch hẹn không có nút chọn: nút chọn lịch cần hủy luôn nằm ở gợi ý nhanh.
  appointments: "",
  records: "",
  articles: "SUMMARIZE_ARTICLE",
};

export const getQuickReplies = (actions: ChatbotSuggestedAction[], latestResults?: ChatbotResultGroup[]) => {
  const covered = new Set((latestResults || []).map((group) => RESULT_ACTION[group.type]));
  return actions
    // EMERGENCY_ADVICE chỉ là lời khuyên đã nằm trong thẻ cảnh báo, bấm không làm gì thêm.
    .filter((action) => !covered.has(action.type) && action.type !== "EMERGENCY_ADVICE")
    .slice(0, MAX_QUICK_REPLIES);
};

/** Nút "hỏi thêm" mang sẵn câu hỏi đầy đủ (có tên bác sĩ, gói...), gửi đi như người dùng gõ; nhãn ngắn chỉ để hiển thị. */
export const getAskQuestion = (action: ChatbotSuggestedAction) => {
  if (action.type !== "ASK_QUESTION") return null;
  const question = action.payload?.question;
  return typeof question === "string" && question.trim() ? question.trim() : null;
};

// ---- Sang trang đặt lịch ----

/** Đường dẫn trang đặt lịch kèm các lựa chọn đã có (khoa, gói, bác sĩ, ngày, giờ). */
export const buildBookingHref = (draft?: ChatBookingDraft, prefill?: Partial<ChatBookingDraft>) => {
  const source = { ...(draft || {}), ...(prefill || {}) };
  const params = new URLSearchParams();
  (["departmentId", "packageId", "doctorId", "date", "timeSlotId", "timePeriod"] as const).forEach((key) => {
    const value = source[key];
    if (typeof value === "string" && value.trim()) params.set(key, value);
  });
  const query = params.toString();
  return `/dat-lich${query ? `?${query}` : ""}`;
};

export const buildBrowseBookingHref = (prefill?: Partial<ChatBookingDraft>) => {
  const href = buildBookingHref(undefined, { ...prefill, timeSlotId: undefined });
  return `${href}${href.includes("?") ? "&" : "?"}browseSlots=1`;
};

export const buildKunBookingHref = (draft?: ChatBookingDraft, prefill?: Partial<ChatBookingDraft>) => {
  const selection = { ...draft, ...prefill };
  const href = buildBookingHref(selection);
  return selection.doctorId && selection.date && selection.timeSlotId ? `${href}&continueKun=1` : href;
};

/** Thêm phần cần mở sẵn (?tab=) vào đường dẫn trang danh sách; khóa lạ thì bỏ. */
export const withTab = (page: string, tab: unknown) => (typeof tab === "string" && /^[a-z-]+$/.test(tab) ? `${page}?tab=${tab}` : page);

/** Đường dẫn trang đích của nút gợi ý chuyển trang (không cần hỏi máy chủ); null nếu là nút trao đổi với Kun. */
export const getNavigationTarget = (action: ChatbotSuggestedAction, draft?: ChatBookingDraft, signedIn = false) => {
  // Đã đăng nhập thì vào thẳng lịch hẹn; chưa thì qua đăng nhập rồi quay lại.
  if (action.type === "LOOKUP_APPOINTMENT") return signedIn ? "/tai-khoan/lich-hen" : "/tai-khoan/dang-nhap?next=/tai-khoan/lich-hen";
  if (action.type === "LOGIN_REQUIRED") {
    const next = typeof action.payload?.next === "string" && action.payload.next.startsWith("/tai-khoan/") ? action.payload.next : "/tai-khoan/lich-hen";
    return `/tai-khoan/dang-nhap?next=${encodeURIComponent(next)}`;
  }
  if (action.type === "CONTACT_STAFF") return "/ho-tro";
  // Mở thẳng một trang: chỉ nhận đường dẫn trong chính trang web này.
  if (action.type === "OPEN_LIST") {
    const page = action.payload?.web;
    return typeof page === "string" && /^\/[a-z0-9]/.test(page) ? withTab(page, action.payload?.tab) : null;
  }
  if (action.type === "START_BOOKING") {
    const prefill = action.payload?.prefill as Partial<ChatBookingDraft> | undefined;
    if (action.payload?.browseSlots === true) return buildBrowseBookingHref(prefill);
    return prefill?.timeSlotId ? buildKunBookingHref(draft, prefill) : buildBookingHref(draft, prefill);
  }
  return null;
};

export type KunTeaser = { message: string; chips: ChatbotSuggestedAction[] };

const findDepartmentChip: ChatbotSuggestedAction = { type: "VIEW_DEPARTMENTS", label: "Tìm chuyên khoa", payload: {} };
const viewPackagesChip: ChatbotSuggestedAction = { type: "VIEW_PACKAGES", label: "Xem gói khám", payload: {} };

/**
 * Tin nhắn nổi của Kun theo trang đang xem (thay vì một câu chung cho mọi trang), kèm vài nút bấm để hỏi ngay.
 * Trang người dùng đang điền biểu mẫu hay thanh toán thì im lặng, không chen ngang.
 */
export const getKunTeaser = (pathname: string): KunTeaser | null => {
  if (/^\/(dat-lich|thanh-toan|login|tai-khoan)(\/|$)/.test(pathname)) return null;
  if (pathname.startsWith("/kien-thuc/")) return { message: "Cần hỏi thêm về bài viết này? Cứ hỏi Kun, câu trả lời có kèm nguồn.", chips: [findDepartmentChip] };
  if (pathname.startsWith("/kien-thuc")) return { message: "Quý khách đang thắc mắc về sức khỏe? Hỏi Kun để tìm trong các bài đã được bác sĩ duyệt.", chips: [findDepartmentChip] };
  if (pathname.startsWith("/bac-si")) return { message: "Chưa biết nên chọn bác sĩ nào? Kể triệu chứng đang gặp, Kun gợi ý giúp.", chips: [findDepartmentChip] };
  if (pathname.startsWith("/chuyen-khoa")) return { message: "Không rõ nên khám chuyên khoa nào? Mô tả triệu chứng, Kun gợi ý cho Quý khách.", chips: [findDepartmentChip, viewPackagesChip] };
  if (pathname.startsWith("/goi-kham")) return { message: "Cần chọn gói khám phù hợp? Hỏi Kun về giá và nội dung gói nhé.", chips: [viewPackagesChip, findDepartmentChip] };
  return { message: "Chào Quý khách, Kun đây. Cần tìm bác sĩ hay đặt lịch khám, cứ hỏi Kun nhé.", chips: [findDepartmentChip, viewPackagesChip] };
};

// ---- Lỗi gửi tin và trạng thái trả lời đặc biệt ----

/** Lời nhắn theo nguyên nhân lỗi gửi tin: quá nhanh, Kun tạm tắt, mất mạng hoặc lỗi khác. `retryable`: có nên hiện nút "Thử lại". */
export const describeChatError = (error: unknown, online = true): { content: string; kind: ChatMessageKind; retryable: boolean } => {
  const status = typeof error === "object" && error !== null && "status" in error ? Number((error as { status: unknown }).status) : 0;
  if (status === 429) {
    const wait = Number((error as { retryAfterSeconds?: unknown }).retryAfterSeconds);
    const suffix = Number.isFinite(wait) && wait > 0 ? ` Quý khách thử lại sau khoảng ${Math.ceil(wait)} giây.` : " Quý khách đợi một lát rồi hỏi tiếp nhé.";
    return { content: `Quý khách nhắn hơi nhanh nên Kun cần nghỉ một chút.${suffix}`, kind: "rate-limited", retryable: false };
  }
  // Hai tin cùng lúc trong một cuộc trò chuyện (vd. mở hai thẻ): máy chủ chỉ lưu một, tin còn lại cần gửi lại.
  if (status === 409) {
    return { content: "Kun đang trả lời tin trước nên chưa nhận tin này. Quý khách bấm thử lại sau một chút nhé.", kind: "error", retryable: true };
  }
  if (status === 503) {
    return { content: "Kun đang tạm nghỉ. Quý khách xem chuyên khoa, gói khám hoặc nhờ nhân viên hỗ trợ nhé.", kind: "offline", retryable: false };
  }
  if (!online || status === 0) {
    return { content: "Kết nối có vẻ đang gián đoạn nên Kun chưa gửi được tin này. Kiểm tra mạng rồi thử lại nhé.", kind: "network", retryable: true };
  }
  return { content: "Kun chưa gửi được tin này. Quý khách thử lại giúp nhé.", kind: "error", retryable: true };
};

/** Câu trả lời "chưa có thông tin": hệ thống trả (không phải AI, không có nguồn, độ tin cậy thấp) cho câu hỏi thông tin. */
export const isNoInformationReply = (response: { source: string; intent: string; confidence: number; sources?: unknown[] }) =>
  response.source === "SYSTEM" && response.intent === "GENERAL_HOSPITAL_INFO" && response.confidence <= 0.3 && !response.sources?.length;

export type ChatContact = { hotline?: string | null; email?: string | null };

/** Lối đi khi Kun chưa có thông tin: trang có sẵn; số điện thoại và email chỉ hiện khi cơ sở đã cấu hình (không dùng số mẫu). */
export const getNoInformationLinks = (contact: ChatContact = {}) => {
  const links = [
    { href: "/hoi-dap", label: "Câu hỏi thường gặp" },
    { href: "/huong-dan/dat-lich", label: "Hướng dẫn đặt lịch" },
    { href: "/ho-tro", label: "Trang hỗ trợ" },
  ];
  const hotline = contact.hotline?.trim();
  const email = contact.email?.trim();
  if (hotline) links.push({ href: `tel:${hotline.replace(/\s+/g, "")}`, label: `Gọi ${hotline}` });
  if (email) links.push({ href: `mailto:${email}`, label: email });
  return links;
};

// ---- Xóa hội thoại khi đăng xuất ----

/** Khóa lưu cuộc trò chuyện với Kun trong trình duyệt (dùng chung với use-chatbot). */
export const CHATBOT_STORAGE_KEY = "hospital-public-chatbot";

/**
 * Xóa cuộc trò chuyện đã lưu khi người khám đăng xuất: nó có thể chứa thẻ lịch hẹn cá nhân, người dùng tiếp theo trên cùng
 * trình duyệt không được thấy. Gọi ở mọi nơi đăng xuất; không lỗi nếu trình duyệt chặn bộ nhớ.
 */
export const clearStoredChatbotConversation = () => {
  try {
    window.localStorage.removeItem(CHATBOT_STORAGE_KEY);
  } catch {
    // Trình duyệt chặn bộ nhớ: không có gì để xóa.
  }
};
