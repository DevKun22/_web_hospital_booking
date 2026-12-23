// Bảng khai báo mọi nguồn dữ liệu trong tài khoản mà Kun tra được: tên gọi, trạng thái, mô tả cho AI. Lời nhắc AI, đường lùi
// không có AI, câu gọi thẳng tên mục và bộ lọc đều đọc từ đây; thêm mục hay trạng thái chỉ sửa ở một chỗ.
// Mọi mẫu khớp trên câu đã bỏ dấu. Tệp này không đọc dữ liệu nên đưa vào lời nhắc AI được.

export const ACCOUNT_TOPICS = {
  APPOINTMENT: {
    title: "Lịch hẹn",
    description: "lịch khám đã đặt của chính người hỏi: sắp tới, đã khám, đã hủy",
    signal: /(?<!dat )\b(lich hen|lich kham|cuoc hen|lich da dat)\b/,
    statuses: {
      UPCOMING: { label: "Sắp tới", signal: /\b(sap toi|sap den|chua kham|dang cho)\b/ },
      DONE: { label: "Đã khám", signal: /\b(da kham|hoan thanh|kham xong)\b/ },
      CANCELLED: { label: "Đã hủy", signal: /\b(da huy|bi huy)\b/ },
    },
  },
  INVOICE: {
    title: "Hóa đơn",
    description: "tiền của chính người hỏi: còn phải trả, đã trả, tiền được hoàn, hóa đơn, viện phí",
    signal: /\b(hoa don|vien phi|bill|con no|no (bao nhieu|tien)|phai tra|chua tra|chua thanh toan|thanh toan chua|da tra|tien (thuoc|kham)|duoc hoan|hoan (tien|lai))\b/,
    statuses: {
      UNPAID: { label: "Chờ trả", signal: /\b(chua (tra|thanh toan|dong)|cho (tra|thanh toan)|con no|phai tra)\b/ },
      PAID: { label: "Đã thanh toán", signal: /\b(da (tra|thanh toan|dong))\b/ },
      REFUND_PENDING: { label: "Chờ hoàn", signal: /\b(cho hoan|duoc hoan|hoan (tien|lai))\b/ },
      REFUNDED: { label: "Đã hoàn", signal: /\b(da hoan)\b/ },
      CANCELLED: { label: "Đã hủy", signal: /\b(da huy|bi huy)\b/ },
    },
  },
  PRESCRIPTION: {
    title: "Đơn thuốc",
    description: "đơn thuốc bác sĩ đã kê cho chính người hỏi, đã cấp hay chưa (không phải xin tư vấn uống thuốc gì)",
    signal: /\b(don thuoc|toa thuoc|thuoc bac si (ke|cho))\b/,
    statuses: {
      WAITING: { label: "Chờ cấp", signal: /\b(chua (cap|lay|nhan)|cho (cap|lay|nhan))\b/ },
      DISPENSED: { label: "Đã cấp", signal: /\b(da (cap|lay|nhan))\b/ },
    },
  },
  MEDICAL_RECORD: {
    title: "Kết quả khám",
    description: "phiếu khám, kết quả khám, xét nghiệm của chính người hỏi đã có chưa, xem ở đâu",
    signal: /\b(ket qua|phieu kham|ho so kham)\b/,
    statuses: {},
  },
  NOTIFICATION: {
    title: "Thông báo",
    description: "thông báo gửi cho tài khoản, có gì mới",
    signal: /\b(thong bao)\b/,
    statuses: { UNREAD: { label: "Chưa đọc", signal: /\b(chua (doc|xem))\b/ } },
  },
  TODO: {
    title: "Việc cần làm",
    description: "tổng quan tài khoản: có việc gì cần làm, còn gì đang chờ, nhắc việc",
    signal: /\b(viec (gi )?(can|phai) lam|co viec gi|con gi (dang )?cho|tong quan tai khoan)\b/,
    statuses: {},
  },
} as const;

export type AccountTopic = keyof typeof ACCOUNT_TOPICS;

export const ACCOUNT_TOPIC_KEYS = Object.keys(ACCOUNT_TOPICS) as AccountTopic[];

type StatusDef = { label: string; signal: RegExp };
export const statusesOf = (topic: AccountTopic) => Object.entries(ACCOUNT_TOPICS[topic].statuses) as [string, StatusDef][];

export const ACCOUNT_STATUS_KEYS = [...new Set(ACCOUNT_TOPIC_KEYS.flatMap((topic) => statusesOf(topic).map(([key]) => key)))];

export const accountTopicPrompt = () =>
  ACCOUNT_TOPIC_KEYS.map((key) => {
    const statuses = statusesOf(key).map(([status, def]) => `${status} (${def.label})`);
    return `- ${key}: ${ACCOUNT_TOPICS[key].description}.${statuses.length ? ` Trạng thái: ${statuses.join(", ")}.` : ""}`;
  }).join("\n");

/** Trạng thái được nhắc trong câu, chỉ lấy trạng thái thuộc các mục đang hỏi. */
export const matchStatuses = (folded: string, topics: AccountTopic[]) => [
  ...new Set(topics.flatMap((topic) => statusesOf(topic).filter(([, def]) => def.signal.test(folded)).map(([key]) => key))),
];

export type AccountPeriod = { from: string; to: string; label: string };

const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const PERIOD = /\b(hom nay|hom qua|tuan nay|thang nay|thang truoc)\b/;

/** Khoảng ngày người hỏi nhắc tới, tính theo ngày Việt Nam truyền vào. */
export const matchPeriod = (folded: string, today: string): AccountPeriod | null => {
  const phrase = folded.match(PERIOD)?.[1];
  if (!phrase) return null;
  if (phrase === "hom nay") return { from: today, to: today, label: "hôm nay" };
  if (phrase === "hom qua") return { from: shift(today, -1), to: shift(today, -1), label: "hôm qua" };
  if (phrase === "tuan nay") {
    const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    return { from: shift(today, -weekday), to: shift(today, 6 - weekday), label: "tuần này" };
  }
  const first = `${today.slice(0, 7)}-01`;
  if (phrase === "thang nay") return { from: first, to: `${today.slice(0, 7)}-31`, label: "tháng này" };
  const last = shift(first, -1);
  return { from: `${last.slice(0, 7)}-01`, to: last, label: "tháng trước" };
};

/** Hỏi cho người thân (hồ sơ đặt hộ) thay vì cho chính chủ tài khoản. */
const RELATIVE = /\b(nguoi than|con (toi|minh|em)|cua (con|bo|me|vo|chong|ba|ong)( toi| minh)?)\b/;
export const asksForRelative = (folded: string) => RELATIVE.test(folded);

// Đường lùi khi AI không chạy: phải vừa nhắc tới một nguồn dữ liệu vừa nói về chính mình, và không phải câu hỏi quy định chung.
const PERSONAL_CUE = /\b(toi|minh|em|cua toi)\b|\b(con no|chua tra|chua thanh toan|duoc hoan|co viec gi|viec can lam)\b/;
const GENERAL_QUESTION = /\b(bao lau|truoc may|quy dinh|chinh sach|the nao|duoc khong|cach nao|bang gi|gia bao nhieu|gom (nhung )?gi|truoc khi)\b/;

export const matchAccountTopics = (foldedMessage: string): AccountTopic[] =>
  PERSONAL_CUE.test(foldedMessage) && !GENERAL_QUESTION.test(foldedMessage)
    ? ACCOUNT_TOPIC_KEYS.filter((key) => ACCOUNT_TOPICS[key].signal.test(foldedMessage))
    : [];

// Từ đệm được phép đi kèm khi người hỏi gọi thẳng tên mục ("cho tôi xem hóa đơn", "đơn thuốc của mình").
const FILLER =
  /\b(cho|xem|tra cuu|kiem tra|liet ke|danh sach|cac|nhung|toi|minh|em|anh|chi|cua|giup|voi|nhe|a|di|co|khong|nao|gi|dang|muon|can|gan nhat|moi nhat|tat ca|khoan|cai|con)\b/g;

/**
 * Câu chỉ gọi tên mục, trạng thái, thời gian: trả ngay, không cần AI. Còn chữ nào khác thì để AI hiểu.
 * Câu bắt đầu bằng hành động ghi (hủy, đổi, đặt) không tính là gọi tên.
 */
export const directAccountTopics = (folded: string): AccountTopic[] => {
  let rest = folded.replace(/[?!.,]+/g, " ").trim();
  if (/^(toi (muon |can )?)?(huy|doi|dat|tra giup|thanh toan)\b/.test(rest)) return [];
  const topics = ACCOUNT_TOPIC_KEYS.filter((key) => ACCOUNT_TOPICS[key].signal.test(rest));
  if (!topics.length) return [];
  const patterns = [PERIOD, RELATIVE, ...topics.flatMap((key) => [ACCOUNT_TOPICS[key].signal, ...statusesOf(key).map(([, def]) => def.signal)])];
  for (const pattern of patterns) rest = rest.replace(new RegExp(pattern.source, "g"), " ");
  return rest.replace(FILLER, " ").trim() ? [] : topics;
};

/** Câu có nhắc tên một mục hoặc một chủ đề mới: không được ghép với câu hỏi trước. */
const NEW_SUBJECT = /\b(lich|hoa don|vien phi|don thuoc|toa thuoc|ket qua|phieu kham|thong bao|gio lam|gia|bac si|goi kham|chuyen khoa|dat lich|bao hiem|dia chi)\b/;
export const namesNewSubject = (folded: string) => NEW_SUBJECT.test(folded) || ACCOUNT_TOPIC_KEYS.some((key) => ACCOUNT_TOPICS[key].signal.test(folded));
