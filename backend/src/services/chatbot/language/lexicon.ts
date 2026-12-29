import type { ChatOperation } from "../chatbot.types.js";
import { foldVietnamese } from "../rules/text-normalizer.js";

// Từ điển duy nhất của Kun: mọi mục có trong hệ thống (dữ liệu công khai, kho tri thức, dữ liệu tài khoản, màn hình) và mọi cách gọi.
// Bộ hiểu câu (understand.ts), lời nhắc cho AI, đường lùi khi AI lỗi, bộ lọc tài khoản và nút mở màn đều đọc từ đây.
// Thêm mục, trạng thái hay cách gọi mới: chỉ sửa tệp này. Viết có dấu, bộ hiểu câu tự bỏ dấu.

/** Màn hình của một mục. `kind` cho app bản cũ; `web`, `app` là đường dẫn nội bộ. */
export type Screen = { kind: string; web: string; app: string; tab?: string };

/** Màu của thẻ trên web và app: việc cần làm, sắp tới, đã xong hoặc được nhận tiền, đã hủy. */
export type StatusTone = "TODO" | "UPCOMING" | "DONE" | "CANCELLED";

/** `attention`: việc còn chờ người khám, đứng trước và có viền màu. `tab`: phần của màn danh sách chứa trạng thái này (web và app dùng chung khóa). */
type StatusDef = { label: string; tone?: StatusTone; attention?: true; tab?: string; phrases: readonly string[] };

export type SubjectDef = {
  title: string;
  /** ACCOUNT dữ liệu cá nhân; CATALOG danh mục đặt lịch; INFO kho tri thức; PAGE chỉ có màn hình. */
  group: "ACCOUNT" | "CATALOG" | "INFO" | "PAGE";
  description: string;
  phrases: readonly string[];
  statuses?: Readonly<Record<string, StatusDef>>;
  /** Tên nhóm các mục không còn chờ gì, khi "Đã xong" không đúng nghĩa. */
  restTitle?: string;
  /** Gọi thẳng tên mục thì làm việc này. */
  operation?: ChatOperation;
  screen?: Screen;
  signIn?: boolean;
  /** Từ gốc của mục: chỉ dùng để đối chiếu với điều AI đoán (workflow/verdict.ts), không tự dẫn câu hỏi về mục này. */
  hints?: readonly string[];
};

const CANCELLED: StatusDef = { label: "Đã hủy", tone: "CANCELLED", tab: "cancelled", phrases: ["đã hủy", "bị hủy"] };
/** "Lịch đã qua" là mọi lịch không còn chờ khám, cùng nghĩa với tab "Đã qua" trên web và app. */
const PAST = ["đã qua", "đã qua ngày"];

export const SUBJECTS = {
  APPOINTMENT: {
    title: "Lịch hẹn",
    group: "ACCOUNT",
    description: "lịch khám đã đặt của chính người hỏi: sắp tới, đã khám, đã hủy",
    hints: ["lịch", "hẹn", "khám", "dời"],
    phrases: ["lịch hẹn", "lịch khám", "cuộc hẹn", "lịch đã đặt"],
    statuses: {
      UPCOMING: { label: "Sắp tới", tone: "UPCOMING", attention: true, tab: "upcoming", phrases: ["sắp tới", "sắp đến", "chưa khám", "chờ khám"] },
      OVERDUE: { label: "Chưa ghi nhận đến khám", tab: "history", phrases: [...PAST, "quá hạn", "quá giờ", "lỡ hẹn"] },
      UNCLOSED: { label: "Đã đến, chưa ghi nhận khám xong", tab: "history", phrases: PAST },
      NO_SHOW: { label: "Không đến khám", tab: "history", phrases: [...PAST, "lỡ hẹn", "vắng mặt"] },
      DONE: { label: "Đã khám xong", tab: "history", phrases: [...PAST, "đã khám", "hoàn thành", "đã hoàn thành", "khám xong"] },
      MOVED: { label: "Đã đổi lịch", tab: "cancelled", phrases: ["đã dời", "đã đổi"] },
      CANCELLED,
    },
    restTitle: "Đã qua",
    screen: { kind: "appointment", web: "/tai-khoan/lich-hen", app: "/appointments" },
    signIn: true,
  },
  INVOICE: {
    title: "Hóa đơn",
    group: "ACCOUNT",
    description: "tiền của chính người hỏi: còn phải trả, đã trả, tiền được hoàn, hóa đơn, viện phí",
    hints: ["tiền", "phí", "nợ"],
    phrases: ["hóa đơn", "viện phí", "bill", "nợ bao nhiêu", "nợ tiền", "tiền thuốc", "tiền khám"],
    statuses: {
      UNPAID: {
        label: "Chờ trả",
        tone: "TODO",
        attention: true,
        tab: "pending",
        phrases: ["chưa trả", "chưa thanh toán", "chưa đóng", "chờ trả", "chờ thanh toán", "còn nợ", "phải trả", "thanh toán chưa"],
      },
      PAID: { label: "Đã thanh toán", tab: "paid", phrases: ["đã trả", "đã thanh toán", "đã đóng", "trả rồi", "đóng rồi", "đóng tiền rồi", "thanh toán rồi"] },
      REFUND_PENDING: { label: "Chờ hoàn", tone: "DONE", attention: true, tab: "paid", phrases: ["chờ hoàn", "chờ hoàn tiền", "được hoàn", "được hoàn tiền", "hoàn tiền", "hoàn lại", "tiền hoàn"] },
      REFUNDED: { label: "Đã hoàn", tab: "other", phrases: ["đã hoàn", "đã hoàn tiền"] },
      CANCELLED: { ...CANCELLED, tab: "other" },
    },
    screen: { kind: "invoice", web: "/tai-khoan/hoa-don", app: "/invoices" },
    signIn: true,
  },
  PRESCRIPTION: {
    title: "Đơn thuốc",
    group: "ACCOUNT",
    description: "đơn thuốc bác sĩ đã kê cho chính người hỏi, đã cấp hay chưa (không phải xin tư vấn uống thuốc gì)",
    hints: ["đơn", "thuốc"],
    phrases: ["đơn thuốc", "toa thuốc", "thuốc bác sĩ kê", "thuốc bác sĩ cho"],
    statuses: {
      UNPAID: { label: "Chờ thanh toán", tone: "TODO", attention: true, phrases: ["chưa thanh toán", "chưa trả tiền", "chờ thanh toán"] },
      PREPARING: { label: "Đang lập hóa đơn", phrases: ["đang xử lý", "đang chuẩn bị"] },
      CONTACT: { label: "Cần liên hệ quầy thuốc", tone: "TODO", attention: true, phrases: ["cần liên hệ", "phải liên hệ"] },
      WAITING: { label: "Chờ nhận", tone: "TODO", attention: true, phrases: ["chưa cấp", "chưa lấy", "chưa nhận", "chờ cấp", "chờ lấy", "chờ nhận"] },
      DISPENSED: { label: "Đã nhận", tone: "DONE", phrases: ["đã cấp", "đã lấy", "đã nhận", "cấp rồi", "lấy rồi", "nhận rồi"] },
      SELF_BUY: { label: "Tự mua", phrases: ["tự mua"] },
      OUT_OF_STOCK: { label: "Hết thuốc, mua bên ngoài", phrases: ["hết thuốc", "mua ngoài", "mua bên ngoài"] },
      CANCELLED: { ...CANCELLED, tab: undefined },
    },
    screen: { kind: "prescription", web: "/tai-khoan/ho-so-suc-khoe", app: "/prescriptions", tab: "prescriptions" },
    signIn: true,
  },
  MEDICAL_RECORD: {
    title: "Kết quả khám",
    group: "ACCOUNT",
    description: "phiếu khám, kết quả khám, xét nghiệm của chính người hỏi đã có chưa, xem ở đâu",
    phrases: ["kết quả", "kết quả khám", "kết quả xét nghiệm", "phiếu khám", "hồ sơ khám", "bệnh án"],
    screen: { kind: "medical_record", web: "/tai-khoan/ho-so-suc-khoe", app: "/medical-records" },
    signIn: true,
  },
  NOTIFICATION: {
    title: "Thông báo",
    group: "ACCOUNT",
    description: "thông báo gửi cho tài khoản, có gì mới",
    hints: ["có gì mới", "báo"],
    phrases: ["thông báo"],
    statuses: { UNREAD: { label: "Chưa đọc", tone: "UPCOMING", attention: true, phrases: ["chưa đọc", "chưa xem"] } },
    screen: { kind: "notification", web: "/tai-khoan/thong-bao", app: "/notifications" },
    signIn: true,
  },
  TODO: {
    title: "Việc cần làm",
    group: "ACCOUNT",
    description: "tổng quan tài khoản: có việc gì cần làm, còn gì đang chờ, nhắc việc",
    phrases: ["việc cần làm", "việc phải làm", "việc gì cần làm", "việc gì phải làm", "có việc gì", "có việc gì cần làm", "có việc gì phải làm", "còn gì chờ", "còn gì đang chờ", "tổng quan tài khoản"],
  },
  DEPARTMENT: {
    title: "Chuyên khoa",
    group: "CATALOG",
    description: "danh sách chuyên khoa",
    phrases: ["chuyên khoa", "khoa khám"],
    operation: "SEARCH_DEPARTMENT",
    screen: { kind: "department", web: "/chuyen-khoa", app: "/departments" },
  },
  DOCTOR: {
    title: "Bác sĩ",
    group: "CATALOG",
    description: "danh sách bác sĩ",
    phrases: ["bác sĩ", "bs", "thầy thuốc", "đội ngũ bác sĩ"],
    operation: "SEARCH_DOCTOR",
    screen: { kind: "doctor", web: "/bac-si", app: "/doctors" },
  },
  PACKAGE: {
    title: "Gói khám",
    group: "CATALOG",
    description: "danh sách gói khám",
    phrases: ["gói khám"],
    operation: "SEARCH_PACKAGE",
    screen: { kind: "package", web: "/goi-kham", app: "/packages" },
  },
  BOOKING: {
    title: "Đặt lịch khám",
    group: "CATALOG",
    description: "đặt lịch khám mới",
    phrases: ["đặt lịch", "đặt lịch khám", "đặt lịch hẹn", "đặt khám", "đăng ký khám"],
    operation: "START_BOOKING",
    screen: { kind: "booking", web: "/dat-lich", app: "/booking" },
  },
  ARTICLE: {
    title: "Kiến thức sức khỏe",
    group: "PAGE",
    description: "bài viết kiến thức sức khỏe",
    phrases: ["kiến thức sức khỏe", "kiến thức", "bài viết", "bài viết mới", "bài viết nào mới", "bài viết gì mới", "bài mới", "bài nào mới"],
    screen: { kind: "article", web: "/kien-thuc", app: "/articles" },
  },
  SUPPORT: {
    title: "Hỗ trợ",
    group: "PAGE",
    description: "liên hệ nhân viên hỗ trợ",
    phrases: ["liên hệ", "hỗ trợ", "nhân viên hỗ trợ", "trang hỗ trợ", "gặp nhân viên", "tổng đài"],
    screen: { kind: "support", web: "/ho-tro", app: "/support" },
  },
  PROFILE: {
    title: "Hồ sơ cá nhân",
    group: "PAGE",
    description: "hồ sơ, thông tin cá nhân, bảo hiểm của tài khoản",
    phrases: ["hồ sơ cá nhân", "thông tin cá nhân", "hồ sơ của tôi", "tài khoản"],
    screen: { kind: "profile", web: "/tai-khoan/ho-so", app: "/profile" },
    signIn: true,
  },
  DEPENDENT: {
    title: "Hồ sơ người thân",
    group: "PAGE",
    description: "hồ sơ người thân được đặt lịch hộ",
    phrases: ["hồ sơ người thân", "thêm người thân"],
    screen: { kind: "dependent", web: "/tai-khoan/ho-so", app: "/dependents" },
    signIn: true,
  },
  LOGIN: {
    title: "Đăng nhập",
    group: "PAGE",
    description: "đăng nhập hoặc tạo tài khoản",
    phrases: ["đăng nhập", "đăng ký tài khoản", "tạo tài khoản", "mở tài khoản"],
    operation: "OPEN_SCREEN",
  },
  PAYMENT: {
    title: "Thanh toán",
    group: "INFO",
    description: "cách thanh toán",
    phrases: ["thanh toán", "vnpay", "chuyển khoản", "thẻ ngân hàng", "mất phí", "phí"],
  },
  PRICE: { title: "Giá khám", group: "INFO", description: "giá khám", phrases: ["giá", "giá bao nhiêu", "bảng giá", "giá khám", "bao nhiêu tiền", "phí khám", "chi phí", "chi phí khám", "tiền khám bao nhiêu"] },
  HOURS: {
    title: "Giờ làm việc",
    group: "INFO",
    description: "giờ làm việc",
    phrases: ["giờ làm", "giờ làm việc", "giờ mở cửa", "mở cửa", "đóng cửa", "làm việc", "có làm không"],
  },
  ADDRESS: { title: "Địa chỉ", group: "INFO", description: "địa chỉ cơ sở khám", phrases: ["địa chỉ", "cơ sở ở đâu", "cơ sở khám ở đâu", "đường đi"] },
  INSURANCE: { title: "Bảo hiểm", group: "INFO", description: "bảo hiểm y tế", phrases: ["bảo hiểm", "bảo hiểm y tế", "bhyt"] },
} as const satisfies Record<string, SubjectDef>;

export type SubjectKey = keyof typeof SUBJECTS;
export const SUBJECT_KEYS = Object.keys(SUBJECTS) as SubjectKey[];
export const subjectOf = (key: SubjectKey): SubjectDef => SUBJECTS[key];

/** Mục có màn hình (hoặc là lối đăng nhập): những thứ Kun được phép đưa nút mở. */
export const SCREEN_KEYS = SUBJECT_KEYS.filter((key) => key === "LOGIN" || subjectOf(key).screen);

/** Việc người dùng muốn làm. Việc thay đổi dữ liệu không bao giờ được đoán từ chữ gần giống. */
const ACTS = {
  /** Xin hẳn một nút, một trang: mục đó không có thì phải nói là không có. */
  OPEN: ["nút", "trang", "màn hình", "menu", "đường dẫn", "link"],
  /** Hỏi chỗ: chỉ có nghĩa mở màn khi đi cùng một mục ("hóa đơn ở đâu"), còn "khám ở đâu" là chuyện khác. */
  WHERE: ["mở", "vào", "mục", "chuyển tới", "đi tới", "bấm vào đâu", "ở đâu", "ở chỗ nào", "chỗ nào"],
  BOOK: ["đặt", "book"],
  CANCEL: ["hủy", "khóa hủy"],
  RESCHEDULE: ["đổi giờ", "đổi ngày khám", "đổi giờ khám", "trễ hẹn", "không đến"],
  PAY: ["trả giúp", "trả hộ", "trả giùm", "trả luôn", "thanh toán giúp", "thanh toán hộ", "thanh toán giùm", "thanh toán luôn"],
} as const;
export type Act = keyof typeof ACTS;

/** Nói liền việc và lịch hẹn ("hủy lịch hẹn", "dời lịch khám"): vừa là việc, vừa chỉ rõ mục. */
const APPOINTMENT_ACTS: { act: Act; verbs: string[] }[] = [
  { act: "CANCEL", verbs: ["hủy", "xóa", "bỏ"] },
  { act: "RESCHEDULE", verbs: ["đổi", "đổi lại", "dời", "chuyển", "lùi"] },
];
const APPOINTMENT_NOUNS = ["lịch", "lịch hẹn", "lịch khám", "cuộc hẹn"];

/** Câu dành cho chính trợ lý. "làm lại xét nghiệm" còn chữ khác nên không thành yêu cầu làm lại (xem understand.ts). */
const TALK = {
  GREETING: ["xin chào", "chào", "chào bác sĩ", "chào buổi sáng", "chào buổi chiều", "chào buổi tối", "hello", "hi", "alo", "hey", "ê"],
  ABILITY: [
    "làm được gì", "làm được những gì", "giúp được gì", "giúp được những gì", "hỗ trợ gì", "hỗ trợ được gì", "hỗ trợ được những gì", "có thể giúp gì", "có chức năng gì", "chức năng gì", "có thể làm gì", "có thể làm những gì", "là ai", "là người thật", "là người thật hay máy", "là người hay máy", "là robot", "là máy",
  ],
  RESET: ["thôi làm lại", "thôi làm lại từ đầu", "làm lại", "làm lại từ đầu", "bắt đầu lại", "bắt đầu lại từ đầu", "xóa hết", "xóa hết lựa chọn", "xóa lựa chọn", "đặt lại", "đặt lại từ đầu", "hủy lựa chọn", "chọn lại", "chọn lại từ đầu"],
} as const;
export type Talk = keyof typeof TALK;

const PERIODS = { TODAY: ["hôm nay"], YESTERDAY: ["hôm qua"], THIS_WEEK: ["tuần này"], THIS_MONTH: ["tháng này"], LAST_MONTH: ["tháng trước"] } as const;
export type Period = keyof typeof PERIODS;
export const PERIOD_KEYS = Object.keys(PERIODS) as Period[];

/** Dấu hiệu đang hỏi quy định, cách làm, giá chung hoặc báo lỗi: không tra tài khoản, không đưa nút thay câu trả lời. */
const GENERAL = [
  "bao lâu", "trước mấy", "được không", "có được", "có thể", "thế nào", "như thế nào", "ra sao", "tính sao", "quy định", "chính sách", "cách", "cách nào", "bằng gì", "gồm gì",
  "gồm những gì", "hạng mục", "trước khi", "giá bao nhiêu", "mất phí", "mất tiền", "mấy lần", "tối đa", "tại sao", "vì sao", "nên chọn ngày nào", "nên khám ngày nào", "nên đi ngày nào", "làm gì tiếp", "làm gì tiếp theo", "bị lỗi", "lỗi", "quên", "nếu",
  // Nhờ kê đơn hoặc hỏi dữ liệu của người không thuộc tài khoản: không phải tra cứu của chính mình.
  "kê đơn", "kê đơn thuốc", "kê thuốc", "người khác",
];

const RELATIVE = ["người thân", "con tôi", "con mình", "con em", "của con", "của bố", "của ba", "của mẹ", "của vợ", "của chồng", "của ông", "của bà"];
const ME = ["tôi", "mình", "em", "của tôi", "của mình", "của em"];
const BOT = ["kun", "bạn", "chatbot", "trợ lý", "bot"];
const REFERENCE = ["khoa này", "khoa đó", "khoa ấy", "này", "đó", "kia", "ấy", "vừa rồi", "trên"];

/** Chỉ hỏi một mục: lần gần đây nhất, hoặc lịch sắp tới gần nhất. */
const LATEST = ["gần nhất", "mới nhất", "gần đây nhất", "vừa xong", "lần cuối"];

/** Hỏi còn chỗ hay không. Chỉ để phân biệt "xem giờ trống" với "xem danh sách bác sĩ", không làm mất các cụm khác trong câu. */
export const AVAILABILITY = ["còn trống", "có trống", "giờ trống", "lịch trống", "trống lịch", "trống giờ", "còn lịch", "có lịch", "còn giờ", "còn chỗ", "còn suất", "còn ai", "rảnh"].map(foldVietnamese);

/** Hỏi số lượng. "Bao nhiêu" đứng một mình thường là hỏi giá nên phải đi liền thứ cần đếm. */
const COUNT = ["bao nhiêu người", "mấy người", "bao nhiêu cái", "mấy cái", "số lượng", "tổng số"];
const COUNT_WORDS = ["bao nhiêu", "mấy", "số lượng", "tổng số", "số", "có đông", "có nhiều"];
const COUNT_NOUNS: { key: SubjectKey; nouns: string[] }[] = [
  { key: "DOCTOR", nouns: ["bác sĩ"] },
  { key: "DEPARTMENT", nouns: ["chuyên khoa", "khoa"] },
  { key: "PACKAGE", nouns: ["gói khám", "gói"] },
  { key: "APPOINTMENT", nouns: ["lịch hẹn", "lịch khám"] },
  { key: "INVOICE", nouns: ["hóa đơn"] },
  { key: "PRESCRIPTION", nouns: ["đơn thuốc"] },
  { key: "NOTIFICATION", nouns: ["thông báo"] },
];

/** Xin liệt kê danh mục ("có những khoa nào", "danh sách gói khám"). Mục của tài khoản không cần: gọi tên là đã liệt kê. */
const LIST_WORDS = ["những", "các", "danh sách", "danh sách các", "liệt kê", "liệt kê các", "kể tên", "kể tên các", "tên các", "tất cả các"];
const listPhrases = (noun: string) => [...LIST_WORDS.map((word) => `${word} ${noun}`), `có ${noun} nào`, `có ${noun} gì`];

/** Từ đệm: có hay không cũng không đổi ý câu. */
const FILLERS = [
  "cho", "xem", "coi", "tra cứu", "kiểm tra", "liệt kê", "danh sách", "các", "những", "nhiều", "anh", "chị", "ơi", "của", "giúp", "giùm", "hộ", "với", "nhé", "nha", "nhỉ", "ạ", "à", "đi", "dạ",
  "có", "nào", "gì", "đang", "muốn", "cần", "xin", "tất cả", "khoản", "cái", "con", "còn", "ở", "và", "admin", "ad", "đâu", "lại", "tìm", "là", "thì", "có chưa", "vậy", "thế", "để xem", "gì mới", "cho hỏi", "xin hỏi", "tổng cộng", "ở đây", "bên mình",
];

export type Tag =
  | { type: "subject"; key: SubjectKey }
  | { type: "status"; key: string; subject: SubjectKey }
  | { type: "act"; key: Act }
  | { type: "talk"; key: Talk }
  | { type: "period"; key: Period }
  | { type: "count" | "list" | "general" | "relative" | "me" | "bot" | "reference" | "latest" | "filler" };

/** `spoken`: cách viết có dấu, dùng khi câu có dấu để "tim" (tim mạch) không thành "tìm", "già" không thành "giá". */
export type Phrase = { words: string[]; tags: Tag[]; spoken?: Set<string> };

/** Câu gõ không dấu: các từ này nhiều khả năng mang nghĩa khác từ đệm (tim, đau, ho, già) nên không được bỏ qua. */
const AMBIGUOUS_UNACCENTED = new Set(["tim", "dau", "ho", "da", "gia", "vao", "muc"]);
export const isAmbiguous = (phrase: Phrase) => phrase.words.length === 1 && AMBIGUOUS_UNACCENTED.has(phrase.words[0]);

const build = (): Phrase[] => {
  const table = new Map<string, Phrase>();
  const add = (phrases: readonly string[], ...tags: Tag[]) => {
    for (const phrase of phrases) {
      const folded = foldVietnamese(phrase);
      const entry = table.get(folded) ?? { words: folded.split(" "), tags: [], spoken: new Set<string>() };
      entry.tags.push(...tags);
      entry.spoken?.add(phrase.normalize("NFC"));
      table.set(folded, entry);
    }
  };
  for (const key of SUBJECT_KEYS) {
    const def = subjectOf(key);
    add(def.phrases, { type: "subject", key });
    for (const [status, item] of Object.entries(def.statuses ?? {})) add(item.phrases, { type: "status", key: status, subject: key });
  }
  for (const [key, phrases] of Object.entries(ACTS)) add(phrases, { type: "act", key: key as Act });
  for (const { act, verbs } of APPOINTMENT_ACTS) {
    const said = verbs.flatMap((verb) => APPOINTMENT_NOUNS.map((noun) => `${verb} ${noun}`));
    add(said, { type: "act", key: act }, { type: "subject", key: "APPOINTMENT" });
  }
  for (const [key, phrases] of Object.entries(TALK)) add(phrases, { type: "talk", key: key as Talk });
  for (const [key, phrases] of Object.entries(PERIODS)) add(phrases, { type: "period", key: key as Period });
  for (const { key, nouns } of COUNT_NOUNS) {
    add(COUNT_WORDS.flatMap((word) => nouns.map((noun) => `${word} ${noun}`)), { type: "count" }, { type: "subject", key });
    if (subjectOf(key).group === "CATALOG") add(nouns.flatMap(listPhrases), { type: "list" }, { type: "subject", key });
  }
  add(COUNT, { type: "count" });
  add(GENERAL, { type: "general" });
  add(RELATIVE, { type: "relative" });
  add(ME, { type: "me" });
  add(BOT, { type: "bot" });
  add(REFERENCE, { type: "reference" });
  add(LATEST, { type: "latest" });
  add(FILLERS, { type: "filler" });
  return [...table.values()]
    .map((phrase) => (phrase.words.length === 1 || phrase.words.some((word) => AMBIGUOUS_UNACCENTED.has(word)) || phrase.tags.some((tag) => tag.type === "relative") ? phrase : { words: phrase.words, tags: phrase.tags }))
    .sort((a, b) => b.words.length - a.words.length);
};

export const PHRASES: readonly Phrase[] = build();

/** Danh sách màn hình đưa vào lời nhắc cho AI. */
export const screenPrompt = () => SCREEN_KEYS.map((key) => `- ${key}: ${subjectOf(key).title} (${subjectOf(key).description})`).join("\n");
