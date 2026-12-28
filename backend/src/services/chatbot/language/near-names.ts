import { foldVietnamese } from "../rules/text-normalizer.js";
import { understand } from "./understand.js";

// Tên khoa, bác sĩ, gói khám nói nhầm hoặc gõ sai: so theo âm với tên thật đang có ("hoa tiêm" gần "khoa tim mạch").
// Kết quả ở đây chỉ để HỎI LẠI, không bao giờ tự chọn thay người dùng.

export type NamedKind = "department" | "doctor" | "package";
export type Mention = { kind: NamedKind; /** Nguyên văn người dùng nói, để nhắc lại trong câu hỏi. */ heard: string; words: string[] };

/** Cách đọc chung của các âm hay lẫn: kh/h, ch/tr, s/x, d/gi/r, l/n, iê/i, và âm cuối n/ng/nh, t/c/ch. */
export const soundOf = (word: string) =>
  foldVietnamese(word)
    .replace(/y/g, "i")
    .replace(/^(ngh|ng)/, "N")
    .replace(/^nh/, "J")
    .replace(/^(ch|tr)/, "C")
    .replace(/^kh/, "h")
    .replace(/^ph/, "f")
    .replace(/^gh/, "g")
    .replace(/^gi(?=[aeou])|^[dgr](?=i$)|^[dr]/, "D")
    .replace(/^x/, "s")
    .replace(/^n/, "l")
    .replace(/^(q|c)/, "k")
    .replace(/ie|ia/g, "i")
    .replace(/uo|ua/g, "u")
    .replace(/(ng|nh)$/, "n")
    .replace(/(ch|c)$/, "t");

/** "Khoa" hay bị nghe thành các chữ này. So cả dấu để "hóa đơn" không bị coi là tên khoa. */
const DEPARTMENT_CUES = new Set(["khoa", "hoa", "koa", "khoá", "khóa"]);
/** Không bao giờ là tên: từ chỉ thời gian và từ chung ("khoa khác", "gói nữa"). */
const NOT_NAMES = new Set(["khac", "nua", "duoc", "theo", "do", "ay", "mai", "nay", "mot", "kia", "hom", "ngay", "sang", "trua", "chieu", "toi", "dem", "tuan", "thang", "thu", "gio", "luc", "cuoi", "dau", "sau"]);
const NAME_FILLERS = new Set(["khoa", "chuyen", "goi", "kham", "bac", "si", "bs"]);
const MAX_NAME_WORDS = 4;

const rawWords = (text: string) => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const nameWords = (text: string) => rawWords(text).filter((word) => !NAME_FILLERS.has(foldVietnamese(word)));

/** Chỗ trong câu người dùng gọi tên một khoa, bác sĩ hay gói mà Kun không có trong từ điển; null khi không gọi tên gì. */
export const mentionOf = (message: string): Mention | null => {
  const words = rawWords(message);
  const unknown = new Set(understand(message).unknown);
  const isName = (index: number) => {
    const folded = foldVietnamese(words[index] ?? "");
    // "Minh" không dấu là tên người, không phải "mình".
    return (unknown.has(folded) || words[index] === "minh") && !NOT_NAMES.has(folded) && !DEPARTMENT_CUES.has(words[index]) && !/^\d+$/.test(folded);
  };
  const read = (kind: NamedKind, cue: number, start: number): Mention | null => {
    let end = start;
    while (end < words.length && end - start < MAX_NAME_WORDS && isName(end)) end += 1;
    return end > start ? { kind, heard: words.slice(cue, end).join(" "), words: words.slice(start, end) } : null;
  };
  for (const [index, word] of words.entries()) {
    const next = foldVietnamese(words[index + 1] ?? "");
    const found = DEPARTMENT_CUES.has(word)
      ? read("department", index, index + 1)
      : foldVietnamese(word) === "bac" && next === "si"
        ? read("doctor", index, index + 2)
        : word === "gói" || word === "goi"
          ? read("package", index, index + (next === "kham" ? 2 : 1))
          : null;
    if (found) return found;
  }
  return null;
};

const sameSound = (left: string[], right: string[]) => left.length > 0 && left.length === right.length && left.every((word, index) => soundOf(word) === soundOf(right[index]));

/** Các mục nghe gần giống tên được gọi. Tên bác sĩ phải giống từ hai chữ trở lên, vì nhiều người trùng một chữ. */
export const nearNames = <T>(kind: NamedKind, said: string[], items: T[], nameOf: (item: T) => string): T[] => {
  const words = said.filter((word) => !NAME_FILLERS.has(foldVietnamese(word)));
  const least = kind === "doctor" ? 2 : 1;
  for (let length = words.length; length >= least; length -= 1) {
    const heard = words.slice(0, length);
    const found = items.filter((item) => {
      const name = nameWords(nameOf(item));
      // Họ tên người Việt hay được gọi bằng tên đệm và tên; khoa, gói thì gọi từ chữ đầu.
      const starts = kind === "doctor" ? name.map((_, index) => index) : [0];
      return starts.some((start) => sameSound(heard, name.slice(start, start + length)));
    });
    if (found.length) return found;
  }
  return [];
};

/** Tên từ hai chữ trở lên bị nói nhầm mà không có chữ "khoa" đứng trước ("mai da niễu còn giờ không"). */
export const nearDepartmentInside = <T>(message: string, items: T[], nameOf: (item: T) => string): { heard: string; items: T[] } | null => {
  const words = rawWords(message);
  for (const item of items) {
    const name = nameWords(nameOf(item));
    if (name.length < 2) continue;
    for (let start = 0; start + name.length <= words.length; start += 1) {
      const heard = words.slice(start, start + name.length);
      if (sameSound(heard, name) && heard.some((word, index) => foldVietnamese(word) !== foldVietnamese(name[index]))) return { heard: heard.join(" "), items: [item] };
    }
  }
  return null;
};

const YES = /^(dung|dung roi|dung vay|phai|phai roi|chinh xac|vang|da|da dung|da phai|u|uh|um|ok|oke|okay|co)( (a|nhe|do|kun|roi|vay))*$/;
/** Cả câu chỉ để đồng ý với điều Kun vừa hỏi. */
export const isYes = (message: string) => YES.test(rawWords(message).map(foldVietnamese).join(" "));
