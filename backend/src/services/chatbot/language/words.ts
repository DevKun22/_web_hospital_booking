import { foldVietnamese } from "../rules/text-normalizer.js";

// Nơi duy nhất tách câu thành chữ và xét dấu. Bộ hiểu câu và bộ đọc tên cùng dùng, nên cùng một câu không bị hiểu hai kiểu.
// Dấu được xét theo từng chữ, không theo cả câu: nhiều người gõ chữ có dấu, chữ không ("Bac the có lịch trống không").

/** Cách viết khác của cùng một chữ. Đổi trước khi bỏ dấu, vì "đợi" khác "đổi". Dùng Map vì chữ người dùng gõ có thể trùng tên có sẵn của đối tượng ("constructor"). */
const SAME_WORD = new Map(Object.entries({
  đợi: "chờ", trờ: "chờ", đả: "đã", ko: "không", k: "không", hông: "không", đc: "được",
  sỹ: "sĩ", sy: "sĩ", bsi: "bs", bsy: "bs", bacsi: "bs", bácsĩ: "bs", bacsy: "bs", bácsỹ: "bs", dr: "bs",
}));
/** Câu gõ không dấu: "doi" đứng trước các từ này là "đợi", không phải "đổi". */
const WAIT_BEFORE = new Set(["hoan", "cap", "thanh", "kham"]);

export type Words = {
  /** Nguyên văn, để nhắc lại trong câu trả lời. */
  original: string[];
  /** Chữ thường, đã đưa cách viết khác về một chữ. */
  spoken: string[];
  /** Như `spoken` nhưng bỏ dấu. */
  words: string[];
  /** Người dùng có gõ dấu ở ít nhất một chữ. */
  accented: boolean;
};

export const hasMark = (word: string) => foldVietnamese(word) !== word;

export const readWords = (message: string): Words => {
  const original = message.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
  const raw = original.map((word) => word.toLowerCase());
  const spoken = raw.map((word) => SAME_WORD.get(word) ?? word);
  const folded = spoken.map(foldVietnamese);
  const words = folded.map((word, index) => (word === "doi" && raw[index] === "doi" && WAIT_BEFORE.has(folded[index + 1] ?? "") ? "cho" : word));
  return { original, spoken, words, accented: raw.some(hasMark) };
};

/** Chữ này viết được thành chữ kia: đúng hẳn (SAME), chỉ thiếu dấu (BARE), sai dấu (MARK). */
export type Fit = "SAME" | "BARE" | "MARK";
export const fitOf = (said: string, target: string): Fit | null => {
  if (said === target) return "SAME";
  if (foldVietnamese(said) !== foldVietnamese(target)) return null;
  return hasMark(said) ? "MARK" : "BARE";
};
