import { foldVietnamese } from "./text-normalizer.js";

// Thông tin cá nhân người dùng gõ vào khung chat. Nhật ký chỉ giữ nhãn thay cho số; phần còn lại của câu mới được đem đi hiểu và gửi cho AI.
// Chatbot không cần các thông tin này để trả lời; phần đặt lịch có biểu mẫu riêng.
// Chỉ nhận những thứ có hình dạng rõ. Họ tên, địa chỉ không nhận ở đây vì dễ lẫn với tên bác sĩ và địa chỉ cơ sở.

// Thứ tự quan trọng: dãy dài và có hình dạng riêng đứng trước để không bị mẫu số điện thoại cắt dở.
const PATTERNS: [kind: string, pattern: RegExp][] = [
  ["email", /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g],
  // Mã thẻ BHYT: 2 chữ, 1 số mức hưởng (1-5), 12 số. Mã lịch hẹn (BK và 14 số) không thuộc dạng này.
  ["mã thẻ bảo hiểm y tế", /(?<![\p{L}\d])(?!BK)[A-Z]{2}[ .-]?[1-5](?:[ .-]?\d){12}(?!\d)/giu],
  // Số thẻ ngân hàng 16 hoặc 19 số, viết liền hoặc nhóm bốn số.
  ["số thẻ ngân hàng", /(?<![\p{L}\d])\d{4}(?:[ .-]?\d{4}){3}(?:[ .-]?\d{3})?(?!\d)/gu],
  // CCCD 12 số, CMND 9 số viết liền; CCCD viết cách luôn bắt đầu bằng 0 nên không lẫn với giá tiền.
  ["số giấy tờ", /(?<!\d)(?:\d{12}|\d{9}|0\d{2}(?:[ .-]\d{3}){3}|0\d{3}(?:[ .-]\d{4}){2})(?!\d)/g],
  // Số điện thoại Việt Nam: 0xxxxxxxxx hoặc +84/84 xxxxxxxxx, cho phép cách, chấm, gạch ngang. Ngày "01-02-2026 09 giờ" không phải số điện thoại.
  ["số điện thoại", /(?<!\d)(?!\d{1,2}[.-]\d{1,2}[.-]\d{4}(?!\d))(?:\+?84|0)(?:[\s.-]?\d){8,9}(?!\d)/g],
];

/**
 * Dãy từ 7 số không rõ là gì: số điện thoại gõ thiếu, số tài khoản. Chỉ xét khi cả câu không nói gì khác.
 * Không tính ngày, giá tiền viết có dấu chấm và 14 số của mã lịch hẹn.
 */
const LOOSE_NUMBER = /(?<![\p{L}\d/:])(?!\d{1,2}[.-]\d{1,2}[.-]\d{4}(?!\d))(?!\d{1,3}(?:\.\d{3})+(?!\d))(?!20\d{12}(?!\d))\d(?:[ .-]?\d){6,}(?![\d/:])/gu;

const LABEL = new RegExp(`\\[(?:${PATTERNS.map(([kind]) => kind).join("|")})\\]`, "g");
/** "số điện thoại của tôi là", "căn cước:" đứng ngay trước nhãn: bỏ cùng nhãn để không bị hiểu là đang hỏi về số điện thoại. */
const INTRO = /(?<!\p{L})(?:(?:số|mã)\s+)?(?:điện thoại|sđt|sdt|đt|email|mail|gmail|cccd|cmnd|căn cước(?: công dân)?|chứng minh(?: nhân dân| thư)?|(?:thẻ )?(?:bhyt|bảo hiểm(?: y tế)?)|thẻ(?: ngân hàng| atm)?|số)(?:\s+của)?(?:\s+(?:tôi|mình|em|anh|chị|cháu|con))?\s*(?:là|:)\s*(?=\[)/giu;

/** Từ đi kèm khi chỉ gửi thông tin liên hệ, không hỏi gì. */
const FILLERS = new Set(
  "so dien thoai dt sdt cua toi minh em anh chi chau con la day nhe nha a ah da vang ok va cho gui kun qua ma the bhyt bao hiem y te cccd cmnd can cuoc cong dan chung nhan thu email mail gmail thong tin ngan hang atm nay goi lai lien he lac nhan tin zalo voi giup nho hay alo ngay som duoc khong nhe".split(" "),
);
const CALLBACK = /\b(?:goi|alo|nhan tin|nhan zalo|lien he|lien lac)\b(?! (?:la|gi)\b)/;

export type PersonalData = {
  /** Câu đã thay thông tin cá nhân bằng nhãn: dùng để lưu. */
  text: string;
  /** Câu đã bỏ hẳn thông tin cá nhân: dùng để hiểu và gửi cho AI. */
  rest: string;
  kinds: string[];
  /** Câu chỉ có thông tin cá nhân, không hỏi gì khác. */
  only: boolean;
  wantsCallback: boolean;
};

export const readPersonalData = (message: string): PersonalData => {
  const kinds: string[] = [];
  let text = message;
  for (const [kind, pattern] of PATTERNS) {
    const masked = text.replace(pattern, `[${kind}]`);
    if (masked !== text) kinds.push(kind);
    text = masked;
  }
  const saysNothing = (value: string) => (foldVietnamese(value).toLowerCase().match(/[\p{L}\d]+/gu) ?? []).every((word) => FILLERS.has(word));
  if (!kinds.length && text.search(LOOSE_NUMBER) >= 0 && saysNothing(text.replace(LOOSE_NUMBER, " "))) {
    return { text: text.replace(LOOSE_NUMBER, "[dãy số]"), rest: text.replace(LOOSE_NUMBER, "[dãy số]"), kinds: ["dãy số"], only: true, wantsCallback: false };
  }
  if (!kinds.length) return { text, rest: text, kinds, only: false, wantsCallback: false };
  const rest = text.replace(INTRO, "").replace(LABEL, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/^[\s,.;:!?-]+/, "").replace(/\s+/g, " ").trim();
  const said = foldVietnamese(rest).toLowerCase();
  const only = saysNothing(rest);
  return { text, rest: only ? text : rest, kinds, only, wantsCallback: kinds.includes("số điện thoại") && CALLBACK.test(said) };
};
