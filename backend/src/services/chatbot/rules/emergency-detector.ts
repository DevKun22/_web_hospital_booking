import { foldVietnamese } from "./text-normalizer.js";

// DANH SÁCH NÀY CẦN BÁC SĨ RÀ SOÁT trước khi dùng cho người khám thật. Nguyên tắc: thà báo thừa còn hơn bỏ sót, nên cụm đứng một mình
// (đau ngực, khó thở...) cũng báo, kể cả khi người dùng chỉ hỏi chung; nội dung thẻ cấp cứu là lời nhắc gọi 115 có sẵn, không thêm lời khuyên y khoa.
// Mỗi cụm đã bỏ dấu và khớp theo TỪ NGUYÊN VẸN (không khớp một phần của từ khác). "ngất" xử lý riêng ở dưới vì bỏ dấu sẽ trùng "ngạt", "ngắt".
const emergencyPhrases = [
  "dau nguc",
  "kho tho",
  "ngung tho",
  "co giat",
  "dot quy",
  "liet nua nguoi",
  "yeu liet",
  "meo mieng",
  "non ra mau",
  "non mau",
  "ho ra mau",
  "ho mau",
  "chay mau nhieu",
  "ngo doc",
  "tu tu",
  "tu lam hai",
  "tu hai ban than",
  "dau dau du doi",
  "dau dau dot ngot",
  "khong tho duoc",
  "chay mau khong cam",
  "khong cam duoc mau",
  "bat tinh",
  "soc phan ve",
  "thuoc diet chuot",
  "thuoc tru sau",
  "tho rit",
  "tho ren",
  "rut lom long nguc",
  "long nguc rut lom",
  "goi khong day",
  "goi khong tinh",
  "goi mai khong tinh",
  "goi mai khong day",
  "khong danh thuc duoc",
  "kho danh thuc",
  "ngu li bi",
];

const phrasePattern = (phrase: string) => new RegExp(`(^|[^a-z0-9])${phrase.split(" ").join("[ ]+")}([^a-z0-9]|$)`);
const emergencyPatterns = emergencyPhrases.map(phrasePattern);

// Chuỗi thường "[^\p{L}\p{N}]" mất dấu gạch chéo (thành "[^p{L}p{N}]") nên từng khớp nhầm "ngấtngây"; String.raw giữ nguyên.
const LETTER_BOUNDARY = String.raw`[^\p{L}\p{N}]`;
// Có dấu: khớp đúng từ "ngất" (không bắt "ngạt", "ngắt").
const FAINT_ACCENTED = new RegExp(`(^|${LETTER_BOUNDARY})ngất(${LETTER_BOUNDARY}|$)`, "u");
// Gõ không dấu: "ngat" là từ nhập nhằng; chỉ coi là ngất khi cả tin không có dấu nào và không đi với "mũi", "thở" (ngạt mũi, ngạt thở).
const FAINT_UNACCENTED = /(^|[^a-z0-9])ngat(?!\s+(mui|tho))([^a-z0-9]|$)/;

// Các cụm bỏ dấu sẽ trùng câu thường ("tím tái" với "tim tái khám", "tìm tai mũi họng"; "lơ mơ" với "lo mổ"): có dấu thì khớp đúng chữ,
// gõ không dấu thì chỉ nhận khi đi kèm từ chỉ người hoặc bộ phận cơ thể.
// Căn cứ: NHS, "When to get urgent medical help for babies and children under 5" và "Head injury and concussion".
const ACCENTED_SIGNS = new RegExp(
  `(^|${LETTER_BOUNDARY})(tím tái|tái tím|môi (?:\\p{L}+ )?tím|tím môi|tím (?:cả )?(?:mặt|người)|lơ mơ|l[iìyỳ] bì|hôn mê|mê man|lên cơn giật)(${LETTER_BOUNDARY}|$)`,
  "u",
);
const UNACCENTED_SIGNS =
  /(^|[^a-z0-9])((?:(?:moi|mat|da|nguoi|toan than|tay chan) (?:bi )?|(?:be|chau|con|me|bo|ba|ong) (?:toi |em )?bi )tim tai(?! kham| phat| mui)|(?:nguoi|be|con|me|bo|ba|ong) (?:toi |em )?(?:bi )?(?:lo mo|hon me)|len con giat)([^a-z0-9]|$)/;
// "son môi tím", "môi tím vì son": màu son, không phải thiếu ô-xy.
const LIPSTICK = /(^|[^\p{L}])(son|xăm|phun)([^\p{L}]|$)/u;

// Va đập vùng đầu chỉ báo khi kèm một dấu hiệu nguy hiểm; "cụng đầu nhẹ" thì không.
const HEAD_INJURY = /(^|[^a-z0-9])(dap dau|dap vao dau|va dau|va dap dau|te dau|nga dau|chan thuong (?:vung )?(?:dau|so nao)|dau dap|trung dau)([^a-z0-9]|$)/;
const HEAD_DANGER = /(^|[^a-z0-9])(non|oi|oi mua|lo mo|li bi|lu lan|noi ngong|noi lap|mat tri nho|khong nho gi|yeu tay|yeu chan|te tay|te chan|nhin mo|chay dich|chay mau tai|chay mau mui|buon ngu)([^a-z0-9]|$)/;

const hasDangerSign = (message: string) => {
  const lowered = message.normalize("NFC").toLowerCase();
  const folded = foldVietnamese(lowered);
  if (HEAD_INJURY.test(folded) && HEAD_DANGER.test(folded) && !/khong (?:bi )?(?:non|oi)/.test(folded)) return true;
  if (lowered === folded) return UNACCENTED_SIGNS.test(folded);
  return ACCENTED_SIGNS.test(lowered) && !LIPSTICK.test(lowered);
};

const hasFaintSignal = (message: string) => {
  const lowered = message.normalize("NFC").toLowerCase();
  if (FAINT_ACCENTED.test(lowered)) return true;
  const hasDiacritics = lowered !== foldVietnamese(lowered);
  return !hasDiacritics && FAINT_UNACCENTED.test(lowered);
};

// Hỏi cách phòng ngừa ("phòng ngừa đột quỵ") là câu tìm hiểu, chưa có ai đang gặp nguy hiểm. Chỉ bỏ qua đúng cụm đứng ngay sau lời đó,
// nên câu có thêm dấu hiệu khác vẫn báo; các cụm về tự làm hại không bao giờ được bỏ qua.
const PREVENTION = /(^|[^a-z0-9])(?:phong ngua|phong tranh|ngan ngua|du phong) (?:benh |con |bi )?(?:dot quy|co giat|ngo doc|soc phan ve)(?=[^a-z0-9]|$)/g;

export const hasEmergencySignal = (normalizedMessage: string) => {
  const foldedMessage = foldVietnamese(normalizedMessage).replace(PREVENTION, "$1");
  return hasFaintSignal(normalizedMessage) || hasDangerSign(normalizedMessage) || emergencyPatterns.some((pattern) => pattern.test(foldedMessage));
};
