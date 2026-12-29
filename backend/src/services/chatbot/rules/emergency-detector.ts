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

// Dấu hiệu đột quỵ nói theo lời thường. Căn cứ: CDC, "Signs and Symptoms of Stroke": đột ngột tê hoặc yếu mặt, tay, chân, nhất là một bên người;
// đột ngột khó nói, khó nhìn, mất thăng bằng. Tê yếu cả một bên người thì luôn báo; dấu hiệu lẻ (một tay, nói ngọng, mờ mắt) chỉ báo khi đi kèm
// lời chỉ sự đột ngột, để "bé nói ngọng", "mắt mờ dần" vẫn được tư vấn khoa như thường.
const wholeWords = (source: string) => new RegExp(`(^|[^a-z0-9])(?:${source})(?=[^a-z0-9]|$)`);
const WEAK = "yeu liet|te liet|te yeu|te bi|yeu|te|liet|bai|mat cam giac|khong co cam giac|(?:khong|kho) (?:the )?(?:cu dong|nhuc nhich)|khong (?:nhac|gio|nhuc nhich) (?:duoc|noi)";
const HALF_BODY = "(?:nua|(?:mot|1) nua|(?:mot|1) ben|(?:mot|1) phan) (?:ben )?(?:nguoi|than|co the|tay chan)|tay chan (?:mot|1) ben";
const ONE_LIMB = "(?:tay|chan|mat|canh tay) (?:ben )?(?:trai|phai)|(?:mot|1) (?:ben )?(?:tay|chan|canh tay)|(?:mot|1) ben mat|(?:tay|chan|mat) (?:mot|1) ben|nua mat";
const HALF_BODY_WEAK = wholeWords(`(?:${WEAK}) (?:o |ca |het |han |di )?(?:${HALF_BODY})|(?:${HALF_BODY}) (?:[a-z]+ ){0,3}(?:${WEAK})|ban than bat toai|liet ban than`);
const LIMB_WEAK = wholeWords(`(?:${WEAK}) (?:o |ca |het |han |di )?(?:${ONE_LIMB})|(?:${ONE_LIMB}) (?:[a-z]+ ){0,3}(?:${WEAK})`);
const SUDDEN = wholeWords("dot ngot|dot nhien|bong nhien|bong dung|tu nhien|tu dung|thinh linh|bat ngo|bat thinh linh");
const SPEECH_SIGHT_BALANCE = wholeWords(
  "noi (?:bi )?(?:kho|ngong|lap|liu|khong ro|khong ra|khong duoc)|kho noi|khong noi duoc|(?:do|cung) luoi|khong hieu (?:loi|nguoi khac) noi|mo (?:ca )?(?:(?:mot|hai|1|2) )?(?:ben )?mat|mat (?:bi )?(?:mo|mu)|mu (?:mot|hai|1|2) (?:ben )?mat|nhin (?:mo|khong ro|doi)|khong (?:nhin )?thay gi|khong nhin thay|mat thi luc|mat thang bang|(?:dung|di) khong vung",
);
// "nói đớ" bỏ dấu trùng "nói đó", "nói do": có dấu thì khớp đúng chữ, gõ không dấu chỉ nhận khi đứng cuối câu và có lời chỉ sự đột ngột.
const SLURRED = new RegExp(`(^|${LETTER_BOUNDARY})(nói (?:bị )?đớ|đớ lưỡi|líu lưỡi)(${LETTER_BOUNDARY}|$)`, "u");
const SLURRED_UNACCENTED = /(^|[^a-z0-9])noi do[ .!?]*$/;

// Tai nạn và chất độc. Căn cứ NHS: "Poisoning" (nghi nuốt, chạm hoặc hít phải chất độc), "Snake bites" (mọi vết rắn cắn), "Burns and scalds" (bỏng do điện,
// axit, hóa chất, bỏng sâu, rộng, ở mặt hoặc vùng kín), "Head injury and concussion" (ngã cao, va đập tốc độ cao như tai nạn xe),
// "Vaginal bleeding in pregnancy" (mang thai ra máu nhiều, đau bụng dữ, đau vai, choáng). Điện giật, đuối nước, hóc dị vật: hướng dẫn gọi 115 trong nước.
// Chữ dễ trùng khi bỏ dấu ("rắn cắn" với "phân rắn cần khám") thì câu có dấu phải khớp đúng dấu.
const TOXIC = "thuoc tay|nuoc tay|chat tay|javel|javen|xang|dau hoa|dau hoi|axit|acid|a xit|hoa chat|nuoc rua chen|nuoc rua bon cau|nuoc lau san|nuoc giat|bot giat|con cong nghiep|thuoc chuot|thuoc sau|thuoc tru|thuoc co|thuoc diet|nam doc|la ngon|thuy ngan|pin";
const ACCIDENT = wholeWords(
  `(?:uong|nuot|an|hit|liem|ngam) (?:[a-z]+ ){0,3}(?:${TOXIC})|(?:uong|nuot) (?:nham|lon) (?:[a-z]+ ){0,2}thuoc|(?:uong|dung) (?:[a-z]+ ){0,3}qua lieu|(?:bi )?(?:dien giat|giat dien|set danh)|duoi nuoc|chet duoi|(?:hoc|mac) di vat|bang huyet|mat (?:rat )?nhieu mau|mau (?:chay|phun|ra) (?:khong ngung|xoi xa|lai lang)|khong (?:ngung|cam) (?:duoc )?chay mau|dut lia|tai nan (?:giao thong |xe )?(?:nang|nghiem trong)|(?:roi|nga|te|nhay) (?:tu )?(?:tren )?(?:lau|tang|mai nha|gian giao|cay cao|tren cao)`,
);
const ACCENTED_ACCIDENT = new RegExp(
  `(^|${LETTER_BOUNDARY})(?:rắn (?:\\p{L}+ ){0,2}cắn|(?:bỏng|phỏng) (?:\\p{L}+ ){0,3}(?:nặng|sâu|rộng|điện|axit|acid|hóa chất|hoá chất|toàn thân|mặt|vùng kín|độ (?:3|ba|iii))|tạt axit)(?=${LETTER_BOUNDARY}|$)`,
  "u",
);
const UNACCENTED_ACCIDENT = wholeWords("bi ran (?:doc |luc |ho )?can|ran (?:doc|ho|luc) can|(?:bi )?(?:bong|phong) (?:axit|acid|hoa chat|toan than|do (?:3|ba|iii))");
const HIGH_IMPACT = wholeWords("tai nan|(?:te|nga|dam|tong|dung) xe|xe (?:may |tai |hoi )?(?:dam|tong|dung)|cau thang|tu tren cao");
const PREGNANT = wholeWords("mang thai|mang bau|co thai|co bau|ba bau|bau (?:[0-9]+|may) (?:thang|tuan)|dang bau|thai phu|san phu|thai (?:[0-9]+|may) (?:thang|tuan)");
const BLEEDING = wholeWords("(?:ra|chay|xuat) (?:nhieu )?(?:mau|huyet)|bi huyet");
const BLEEDING_DANGER = wholeWords("nhieu|uot (?:dam |het )?bang|dau bung|dau vai|chong mat|choang|xay xam|xiu|buon non|o at");

const hasAccident = (message: string) => {
  const lowered = message.normalize("NFC").toLowerCase();
  const folded = foldVietnamese(lowered);
  if (ACCIDENT.test(folded.replace(PREVENTION, "$1"))) return true;
  if (HEAD_INJURY.test(folded) && HIGH_IMPACT.test(folded)) return true;
  if (PREGNANT.test(folded) && BLEEDING.test(folded) && BLEEDING_DANGER.test(folded.replace(/khong (?:bi )?(?:dau bung|dau|nhieu|chong mat)/g, ""))) return true;
  return lowered === folded ? UNACCENTED_ACCIDENT.test(folded) : ACCENTED_ACCIDENT.test(lowered);
};

const hasStrokeSign = (message: string) => {
  const lowered = message.normalize("NFC").toLowerCase();
  const folded = foldVietnamese(lowered);
  if (HALF_BODY_WEAK.test(folded) || SLURRED.test(lowered)) return true;
  if (!SUDDEN.test(folded)) return false;
  return LIMB_WEAK.test(folded) || SPEECH_SIGHT_BALANCE.test(folded) || (lowered === folded && SLURRED_UNACCENTED.test(folded));
};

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
const PREVENTION = /(^|[^a-z0-9])(?:phong ngua|phong tranh|phong chong|ngan ngua|du phong) (?:benh |con |bi )?(?:dot quy|co giat|ngo doc|soc phan ve|duoi nuoc|dien giat|bang huyet)(?=[^a-z0-9]|$)/g;

export const hasEmergencySignal = (normalizedMessage: string) => {
  const foldedMessage = foldVietnamese(normalizedMessage).replace(PREVENTION, "$1");
  return hasFaintSignal(normalizedMessage) || hasDangerSign(normalizedMessage) || hasStrokeSign(normalizedMessage) || hasAccident(normalizedMessage) || emergencyPatterns.some((pattern) => pattern.test(foldedMessage));
};
