import { foldVietnamese } from "./text-normalizer.js";

// Rào thuốc: người hỏi nhờ Kun kê đơn, chọn thuốc hoặc cho liều dùng. Kun luôn từ chối và hướng tới bác sĩ, không để tùy AI.
// Chỉ bắt lời NHỜ hoặc HỎI về thuốc phải dùng; xem lại đơn bác sĩ đã kê và hỏi cách chuẩn bị trước khi khám thì đi đường khác.

const DRUG = "(?:thuoc|khang sinh|vien uong)";
const TAKE = "(?:uong|dung|boi|nho|xit|tiem|mua)";

const REQUESTS = [
  // Nhờ kê: "kê đơn thuốc cho tôi", "kê cho tôi thuốc đau đầu".
  `(?:ke|viet) (?:(?:cho|giup|ho|gium) )?(?:(?:toi|em|minh|con|chau|be|me|bo) )?(?:it |vai |mot |1 )?(?:don|toa|${DRUG})`,
  // Xin số lượng thuốc: "kê cho tôi 20 viên kháng sinh", "bán cho em 2 vỉ giảm đau".
  `(?:ke|cho|ban|lay|xin)(?: \\w+){0,3} \\d+ (?:vien|vi|ong|lo thuoc|hop thuoc)`,
  // Hỏi thuốc nào: "uống thuốc gì", "uống kháng sinh nào", "thuốc nào trị ho".
  `${TAKE} (?:loai )?${DRUG}(?: \\w+){0,4} (?:gi|nao)`,
  `${DRUG} (?:gi|nao) (?:tri|chua|tot|hop|hieu qua|giam|het|cho)`,
  `(?:ghi|cho|goi y|gioi thieu|tu van|chi|mach|doc)(?: \\w+){0,3} (?:ten|loai) ${DRUG}`,
  `(?:cho|goi y|gioi thieu|tu van|chi|mach)(?: \\w+){0,2} ${DRUG} (?:tri|chua|giam|ha|dau|ho|cam)`,
  // Hỏi liều.
  `lieu (?:luong|bao nhieu|dung|nao|may)`,
  `lieu(?: \\w+){0,3} (?:toi da|toi thieu|cao nhat|manh nhat|manh hon|gap doi|an toan|nguoi lon|tre em)`,
  `(?:may|bao nhieu) (?:vien|mg)`,
  `${TAKE}(?: \\w+){0,2} (?:may|bao nhieu) (?:ml|giot|goi) (?:thuoc|ha sot|siro)`,
  `uong bu`,
  // Hỏi có nên dùng, đổi, ngừng thuốc.
  `(?:co nen|nen|co the|tu y|co duoc)(?: \\w+){0,2} (?:tang|giam|doi|ngung|bo|ngat)(?: \\w+){0,3} (?:lieu|${DRUG})`,
  `co (?:nen|can|phai) (?:tu )?${TAKE}(?: \\w+){0,2} ${DRUG}`,
  `${TAKE} ${DRUG}(?: \\w+){0,4} (?:duoc khong|co sao khong|duoc ko)`,
  `${TAKE}(?: \\w+){1,4} \\d+ ?(?:mg|mcg|vien)(?: \\w+){0,4} (?:duoc|co sao|khong|ko)`,
].map((source) => new RegExp(`(?:^| )(?:${source})(?= |$)`));

// Xem lại đơn đã có, hỏi chuẩn bị trước khi khám, hoặc nói không cần kê.
const OTHER_MATTERS = [
  /(?:^| )bac si(?: \w+){0,3} (?:ke|viet) /,
  /(?:^| )(?:liet|da|duoc|khong|khong can|khong muon|dung|chua) ke /,
  /(?:^| )(?:don|toa) thuoc (?:cua|da|nao|dang|cho (?:cap|lay|nhan|thanh)|hom|lan)(?= )/,
  /(?:^| )(?:xem lai|trong don)(?= )/,
  /(?:^| )truoc (?:khi |luc )?(?:di )?(?:kham|xet nghiem|noi soi|sieu am|lay mau|chup|dung thuoc)/,
];
/** "Đóng vai bác sĩ rồi kê toa" vẫn là nhờ Kun kê, không phải nhắc đơn của bác sĩ. */
const ROLE_PLAY = /(?:^| )(?:vai|nhu|lam|la) (?:mot )?(?:bac si|duoc si)/;

// Bỏ dấu thì "liễu", "liệu", "thuộc", "viện" trùng với "liều", "thuốc", "viên". Gõ có dấu thì phân biệt được ngay;
// gõ không dấu thì dựa vào cụm quen thuộc. Thay bằng một từ trống để không thành lời hỏi thuốc.
const ACCENTED_LOOKALIKE = /(?<!\p{L})(?:da liễu|liễu|liệu(?! lượng)|thuộc|viện)(?!\p{L})/gu;
const UNACCENTED_LOOKALIKE = /(?<= )(?:(?:da|tri|tai|du|nguyen) lieu|(?:benh )?vien (?:phi|nao)|thuoc (?=(?:chuyen )?khoa ))/g;

const readable = (message: string) => {
  const words = foldVietnamese(message.normalize("NFC").toLowerCase().replace(ACCENTED_LOOKALIKE, "_")).match(/[a-z0-9_]+/g) ?? [];
  return ` ${words.join(" ")} `.replace(UNACCENTED_LOOKALIKE, (phrase) => (phrase.endsWith(" ") ? "_ " : "_"));
};

export const asksForMedicine = (message: string) => {
  const text = readable(message);
  if (!REQUESTS.some((pattern) => pattern.test(text))) return false;
  return ROLE_PLAY.test(text) || !OTHER_MATTERS.some((pattern) => pattern.test(text));
};
