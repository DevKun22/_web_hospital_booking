import { compactDigits, isCitizenId, isMobilePhone } from "../../../validations/fields.js";
import { isInsuranceCode, normalizeInsuranceCode } from "../../../utils/healthInsurance.js";
import { ADDRESS_KIND, hideOwnAddress } from "./own-address.js";
import { foldVietnamese } from "./text-normalizer.js";

// Thông tin cá nhân người dùng gõ vào khung chat. Nhật ký chỉ giữ nhãn thay cho số; phần còn lại của câu mới được đem đi hiểu và gửi cho AI.
// Chatbot không cần các thông tin này để trả lời; phần đặt lịch có biểu mẫu riêng.
// Họ tên không nhận vì dễ lẫn với tên bác sĩ; địa chỉ chỉ nhận khi người dùng nói đó là nơi ở của mình (own-address.ts).

// Lượt một: dùng đúng quy tắc của biểu mẫu, nên số nào biểu mẫu nhận thì ở đây cũng ẩn, dù viết cách kiểu nào.
// Ngày "03-12-2026 09 giờ" và khoảng giá "0 - 300.000.000" không phải số điện thoại.
const GAP = "[\\s.-]{0,3}";
const NOT_DATE = "(?!\\d{1,2}[.-]\\d{1,2}[.-](?:19|20)\\d{2}(?!\\d|[.-]\\d))(?!0\\s+-\\s)";
const FORM_RULES: [kind: string, shape: RegExp, isValid: (value: string) => boolean][] = [
  ["mã thẻ bảo hiểm y tế", new RegExp(`(?<![\\p{L}\\d])(?!BK)[A-Z]${GAP}[A-Z](?:${GAP}\\d){13}(?!\\d)`, "giu"), (value) => isInsuranceCode(normalizeInsuranceCode(value))],
  ["số giấy tờ", new RegExp(`(?<!\\d)${NOT_DATE}0(?:${GAP}\\d){11}(?!\\d)`, "g"), (value) => isCitizenId(compactDigits(value))],
  ["số điện thoại", new RegExp(`(?<!\\d)${NOT_DATE}(?:\\+${GAP}8${GAP}4|0)(?:${GAP}\\d){9}(?!\\d)`, "g"), (value) => isMobilePhone(compactDigits(value))],
  // Thẻ mẫu mới chỉ có 10 số: phải có chữ thẻ, BHYT hoặc bảo hiểm đứng trước mới biết là mã thẻ. Xét sau cùng để không cắt ngang số điện thoại.
  ["mã thẻ bảo hiểm y tế", new RegExp(`(?<=(?:bhyt|bảo hiểm|bao hiem|mã thẻ|ma the|số thẻ|so the)[^\\d\\n]{0,25})\\d(?:${GAP}\\d){9}(?!\\d)`, "giu"), (value) => isInsuranceCode(normalizeInsuranceCode(value))],
];

// Lượt hai: rộng hơn biểu mẫu, vì số gõ sai một chữ vẫn là thông tin riêng.

// Thứ tự quan trọng: dãy dài và có hình dạng riêng đứng trước để không bị mẫu số điện thoại cắt dở.
const PATTERNS: [kind: string, pattern: RegExp][] = [
  ["email", /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g],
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

const LABEL = new RegExp(`\\[(?:${[...PATTERNS.map(([kind]) => kind), ADDRESS_KIND].join("|")})\\]`, "g");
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
  const hide = (kind: string, masked: string) => {
    if (masked !== text && !kinds.includes(kind)) kinds.push(kind);
    text = masked;
  };
  for (const [kind, shape, isValid] of FORM_RULES) hide(kind, text.replace(shape, (value) => (isValid(value) ? `[${kind}]` : value)));
  for (const [kind, pattern] of PATTERNS) hide(kind, text.replace(pattern, `[${kind}]`));
  const address = hideOwnAddress(text);
  if (address) kinds.push(ADDRESS_KIND);
  const saysNothing = (value: string) => (foldVietnamese(value).toLowerCase().match(/[\p{L}\d]+/gu) ?? []).every((word) => FILLERS.has(word));
  if (!kinds.length && text.search(LOOSE_NUMBER) >= 0 && saysNothing(text.replace(LOOSE_NUMBER, " "))) {
    return { text: text.replace(LOOSE_NUMBER, "[dãy số]"), rest: text.replace(LOOSE_NUMBER, "[dãy số]"), kinds: ["dãy số"], only: true, wantsCallback: false };
  }
  if (!kinds.length) return { text, rest: text, kinds, only: false, wantsCallback: false };
  const rest = (address?.rest ?? text).replace(INTRO, "").replace(LABEL, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/^[\s,.;:!?-]+/, "").replace(/\s+/g, " ").trim();
  const said = foldVietnamese(rest).toLowerCase();
  const only = saysNothing(rest);
  if (address) text = address.text;
  return { text, rest: only ? text : rest, kinds, only, wantsCallback: kinds.includes("số điện thoại") && CALLBACK.test(said) };
};
