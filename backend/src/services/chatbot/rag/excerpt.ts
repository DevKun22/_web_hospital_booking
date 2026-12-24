import { foldVietnamese } from "../rules/text-normalizer.js";
import { spokenCoverage } from "./retriever.js";
import type { KnowledgeChunk } from "./rag.types.js";

// Lời văn khi không có AI: chọn vài dòng đúng điều được hỏi trong một đoạn tri thức, thay vì chép cả đoạn.
// Mỗi dòng của đoạn là một trường dữ liệu do rag/chunker.ts viết ra, nên câu trả lời vẫn chỉ gồm chữ có trong nguồn.
// Giá, phí khám, số hạng mục đã có trên thẻ (flows/fact-cards.ts): chỉ nhắc khi người dùng hỏi tới.

type Field = {
  /** Chữ mở đầu dòng trong đoạn tri thức. */
  label: string;
  /** Từ trong câu hỏi (đã bỏ dấu) cho biết người dùng hỏi trường này. */
  asked: RegExp;
  /** Chữ mở đầu khi nói với người dùng; mặc định giữ nguyên nhãn. */
  say?: string;
  /** Không hỏi gì cụ thể thì vẫn nên nói. */
  always?: true;
};

const PRICE = /\b(gia|chi phi|phi kham|phi|bao nhieu tien|het bao nhieu)\b/;

const FIELDS: Partial<Record<KnowledgeChunk["sourceType"], Field[]>> = {
  PACKAGE: [
    { label: "Giá:", asked: PRICE },
    { label: "Hạng mục gồm:", asked: /\b(gom|hang muc|nhung gi|xet nghiem gi)\b/, say: "Gói gồm:" },
    { label: "Đối tượng nên làm:", asked: /\b(ai nen|danh cho|doi tuong|phu hop voi)\b/, say: "Phù hợp với:" },
    { label: "Lưu ý:", asked: /\b(chuan bi|nhin an|luu y|truoc khi|mang theo)\b/, always: true },
    { label: "Thời gian có kết quả:", asked: /\b(ket qua|bao lau)\b/ },
    { label: "Gói có hỗ trợ bảo hiểm y tế.", asked: /\b(bao hiem|bhyt)\b/ },
  ],
  DOCTOR: [
    { label: "Phí khám:", asked: PRICE },
    { label: "Chuyên môn:", asked: /\b(chuyen mon|kham gi|gioi)\b/, always: true },
    { label: "Kinh nghiệm:", asked: /\b(kinh nghiem|may nam|bao nhieu nam|lau nam)\b/, always: true },
    { label: "Lĩnh vực chuyên sâu:", asked: /\b(chuyen sau|linh vuc|kham gi|gioi)\b/ },
    { label: "Quá trình công tác:", asked: /\b(cong tac|tung lam|qua trinh)\b/ },
    { label: "Hiệp hội chuyên môn:", asked: /\b(hiep hoi|thanh vien)\b/ },
    { label: "Tâm niệm nghề nghiệp:", asked: /\btam niem\b/ },
  ],
  DEPARTMENT: [
    { label: "Triệu chứng, vấn đề thường gặp:", asked: /\b(khi nao|trieu chung|dau hieu|kham gi|benh gi|van de)\b/, say: "Các vấn đề thường gặp:" },
  ],
};

const QUESTION_LINE = /^Hỏi: (.*?) Đáp: (.*)$/;
const INTRO_SENTENCES = 2;
/** Một dòng được coi là đúng điều đang hỏi khi có ít nhất chừng này số từ chính. */
const LINE_COVERAGE = 0.6;

const sentencesOf = (text: string) => text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)|[^\s]+/g)?.map((item) => item.trim()).filter(Boolean) ?? [];
const firstSentences = (text: string, count: number) => sentencesOf(text).slice(0, count).join(" ");

/** Tên đã có sẵn chữ "Gói khám", "Khoa" thì không ghép thêm lần nữa. */
export const tidyNames = (text: string) =>
  text
    .replace(/gói khám (?=gói khám)/giu, "")
    .replace(/chuyên khoa (?=(chuyên )?khoa )/giu, "")
    .replace(/bác sĩ (?=(bác sĩ|BS)[\s.])/giu, "");

/** Người dùng hỏi về lịch trống, không phải lịch hẹn đã đặt. */
export const asksSchedule = (question: string) => /\b(lich phu hop|lich trong|lich kham|con lich|ngay nao|con cho|dat lich)\b/.test(foldVietnamese(question));

/** Người dùng đã hỏi trường này của gói khám, bác sĩ, chuyên khoa: không cần gợi ý hỏi lại. */
export const asksField = (type: KnowledgeChunk["sourceType"], label: string, question: string) =>
  FIELDS[type]?.find((field) => field.label === label)?.asked.test(foldVietnamese(question)) ?? false;

/**
 * Các dòng trả lời đúng câu hỏi; không hỏi gì cụ thể thì là phần giới thiệu ngắn. null khi đoạn không chia dòng theo trường (bài viết,
 * chính sách, câu hỏi thường gặp): bên gọi dùng nguyên đoạn.
 */
export const excerptOf = (chunk: KnowledgeChunk, question = ""): string | null => {
  const fields = FIELDS[chunk.sourceType];
  const [, ...body] = chunk.content.split("\n").map((line) => line.trim()).filter(Boolean);
  if (!fields || !body.length) return null;

  // Tên gói, tên khoa không phải điều được hỏi ("Gói khám tim mạch gồm gì" không hỏi về tim mạch).
  const rest = question.normalize("NFC").toLowerCase().split(chunk.title.normalize("NFC").toLowerCase()).join(" ");
  const folded = foldVietnamese(rest);
  const lineOf = (field: Field) => {
    const line = body.find((item) => item.startsWith(field.label));
    return line && (field.say ? `${field.say}${line.slice(field.label.length)}` : line);
  };
  const isField = (line: string) => fields.some((field) => line.startsWith(field.label));

  const answers = body.flatMap((line) => {
    const [, ask, reply] = line.match(QUESTION_LINE) ?? [];
    return ask && reply && (spokenCoverage(ask, rest) ?? 0) >= LINE_COVERAGE ? [reply] : [];
  });
  const picked = [...answers, ...fields.filter((field) => field.asked.test(folded)).flatMap((field) => lineOf(field) ?? [])];
  if (!picked.length) {
    // Không khớp trường nào nhưng có dòng chứa gần đủ điều đang hỏi thì lấy dòng đó.
    const close = body.filter((line) => !QUESTION_LINE.test(line) && (spokenCoverage(rest, line) ?? 0) >= LINE_COVERAGE);
    picked.push(...close.slice(0, 1));
  }
  if (!picked.length) {
    const intro = firstSentences(body.filter((line) => !isField(line) && !QUESTION_LINE.test(line)).join(" "), INTRO_SENTENCES);
    picked.push(...[intro, ...fields.filter((field) => field.always).map((field) => lineOf(field) ?? "")].filter(Boolean));
  }
  return picked.length ? `${chunk.title}. ${[...new Set(picked)].join(" ")}` : null;
};
