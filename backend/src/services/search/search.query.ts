import { askedDoctorGender } from "../chatbot/language/understand.js";
import { foldVietnamese } from "../chatbot/rules/text-normalizer.js";

// Biến câu người dùng gõ thành dạng an toàn để truy vấn full-text: bỏ dấu (cùng foldVietnamese với chatbot và với hàm SQL
// trong migration SearchDocument), chỉ giữ chữ và số, tối đa 10 từ. Nhờ chỉ còn [a-z0-9] nên chuỗi tsquery không thể chứa
// toán tử của Postgres (&, |, !, :, dấu nháy) dù người dùng gõ gì.
const MAX_TOKENS = 10;

// "bs tâm", "bác sĩ tâm" là tìm bác sĩ tên Tâm: chữ xưng hô có ở mọi bác sĩ nên không giúp phân biệt, chỉ cho biết loại cần tìm.
const DOCTOR_WORDS = /^(?:(?:bac si|bs|ths|ts|pgs|gs|ckii?|ck[12])(?: |$))+/;
const GENDER_WORDS = { FEMALE: "nu", MALE: "nam" } as const;
// Chữ đệm không giúp phân biệt nội dung, chỉ bỏ khi phải tìm mục gần nhất.
const FILLER_WORDS = new Set(["cho", "o", "la", "gi", "co", "va", "cua", "gia", "bao", "nhieu", "toi", "can", "muon", "nao", "khong", "duoc", "the"]);
// Từ cuối ngắn hơn mức này thường là đang gõ dở nên phải khớp theo tiền tố ngay.
const WHOLE_WORD_LETTERS = 3;

export const parseSearchText = (raw: string) => {
  const gender = askedDoctorGender(raw);
  const folded = foldVietnamese(raw).split(/[^a-z0-9]+/).filter(Boolean);
  const words = folded.filter((word) => !gender || word !== GENDER_WORDS[gender]).join(" ");
  const name = words.replace(DOCTOR_WORDS, "").trim();
  // Chỉ gõ "bác sĩ" thì giữ nguyên câu, không còn gì khác để tìm; "bác sĩ nữ" thì liệt kê bác sĩ.
  const forDoctor = gender !== null || (Boolean(name) && name !== words);
  const tokens = (name || (gender ? "" : words)).split(" ").filter(Boolean).slice(0, MAX_TOKENS);
  const last = tokens[tokens.length - 1] ?? "";
  const useful = [...new Set(tokens.filter((token) => !FILLER_WORDS.has(token)))];

  return {
    forDoctor,
    gender,
    genderWord: gender ? GENDER_WORDS[gender] : "",
    tokens,
    // Cụm đã chuẩn hóa, dùng để so với tiêu đề (cụm trọn vẹn, bắt đầu bằng cụm). "Bác sĩ nam" còn có thể là người tên Nam.
    phrase: tokens.length || !gender ? tokens.join(" ") : GENDER_WORDS[gender],
    // Mọi từ phải xuất hiện nguyên vẹn: "khoa nhi" không kéo theo "nhiều", "nhìn". Từ cuối quá ngắn thì coi là đang gõ dở.
    wholeQuery: last.length >= WHOLE_WORD_LETTERS ? tokens.join(" & ") : "",
    // Từ cuối (từ đang gõ) khớp theo tiền tố nên gõ dở "tim ma" vẫn ra "tim mạch"; các từ trước khớp nguyên từ.
    tsQuery: tokens.map((token, index) => (index === tokens.length - 1 ? `${token}:*` : token)).join(" & "),
    // Không mục nào chứa đủ mọi từ: các từ để tìm mục khớp nhiều nhất, và số từ ít nhất phải khớp.
    nearTokens: useful,
    nearMinimum: Math.min(2, useful.length),
  };
};
