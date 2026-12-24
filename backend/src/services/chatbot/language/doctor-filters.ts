import { foldVietnamese } from "../rules/text-normalizer.js";

// Điều kiện lọc bác sĩ theo các trường có thật trong hồ sơ: số năm kinh nghiệm, giá khám, số sao.
// Một bảng mẫu câu cho cả ba trường; thêm trường mới thì thêm vào đây, không viết quy tắc riêng cho từng câu hỏi.

export type DoctorField = "experience" | "fee" | "rating";
export type Compare = "gt" | "gte" | "lt" | "lte" | "eq";
export type DoctorCondition = { field: DoctorField; op: Compare; value: number };
export type DoctorCriteria = {
  conditions: DoctorCondition[];
  sort: { field: DoctorField; direction: "asc" | "desc" } | null;
  /** Phần còn lại của câu sau khi bỏ các điều kiện, để đọc tên khoa. */
  rest: string;
};

const COMPARE: [RegExp, Compare][] = [
  [/^(?:it nhat|toi thieu|khong duoi|tu)$/, "gte"],
  [/^(?:khong qua|toi da|khong hon)$/, "lte"],
  [/^(?:tren|hon)$/, "gt"],
  [/^duoi$/, "lt"],
];
const COMPARE_WORDS = "it nhat|toi thieu|khong duoi|khong qua|khong hon|toi da|tren|hon|tu|duoi";
const TAIL = "(?:\\s+(tro len|tro xuong))?";
const YEARS = "nam(?:\\s+(?:co\\s+)?(?:kinh nghiem|hanh nghe|trong nghe|lam nghe))?";
const MONEY = "(\\d+(?:[.,]\\d+)*)\\s*(k|nghin|ngan|trieu|tr|dong|vnd|d)?(?:\\s*dong)?";
const FEE_WORD = "(?:(?:gia|phi|tien|chi phi)(?:\\s+kham)?\\s+)?";

const compareOf = (word: string | undefined, tail: string | undefined, plain: Compare): Compare => {
  if (tail === "tro len") return "gte";
  if (tail === "tro xuong") return "lte";
  return COMPARE.find(([pattern]) => pattern.test(word ?? ""))?.[1] ?? plain;
};

/** "300k", "300 nghìn", "300.000", "1,5 triệu" thành đồng; con số trơ không rõ là tiền thì null. */
const moneyOf = (digits: string, unit: string | undefined) => {
  if (unit === "trieu" || unit === "tr") return Math.round(Number(digits.replace(",", ".")) * 1_000_000);
  const value = Number(digits.replace(/[.,]/g, ""));
  if (unit === "k" || unit === "nghin" || unit === "ngan") return value * 1000;
  return value >= 10_000 ? value : null;
};

/** Thứ tự có ý nghĩa: "đánh giá cao nhất" phải đọc trước "giá cao nhất". */
const SORTS: [RegExp, DoctorField, "asc" | "desc"][] = [
  [/\b(?:duoc\s+)?(?:danh gia|diem|so sao|sao)\s+(?:cao|tot|nhieu)(?:\s+nhat)?\b|\bnhieu sao(?:\s+nhat)?\b/, "rating", "desc"],
  [/(?<!bao )\b(?:nhieu|lau)\s+(?:nam\s+)?kinh nghiem(?:\s+nhat)?\b|\b(?:so nam\s+)?kinh nghiem\s+(?:nhieu|cao|lau)(?:\s+nam)?(?:\s+nhat)?\b|(?<!bao )\b(?:nhieu|lau) nam(?:\s+(?:kinh nghiem|trong nghe))?(?:\s+nhat)?\b/, "experience", "desc"],
  [/\b(?:gia|phi)(?:\s+kham)?\s+(?:re|thap|mem)(?:\s+nhat)?\b|\b(?:kham\s+)?re(?:\s+nhat)\b/, "fee", "asc"],
  [/\b(?:gia|phi)(?:\s+kham)?\s+(?:cao|dat)(?:\s+nhat)?\b|\b(?:kham\s+)?dat nhat\b/, "fee", "desc"],
];

/** Điều kiện lọc bác sĩ trong câu; null khi câu không nêu điều kiện nào. */
export const readDoctorCriteria = (message: string): DoctorCriteria | null => {
  let text = ` ${foldVietnamese(message).toLowerCase().replace(/[?!;:]+/g, " ").replace(/\s+/g, " ").trim()} `;
  const conditions: DoctorCondition[] = [];
  const take = (pattern: RegExp, read: (match: RegExpMatchArray) => DoctorCondition[] | null) => {
    const match = text.match(pattern);
    const found = match && read(match);
    if (!match || !found) return;
    conditions.push(...found);
    text = text.replace(match[0], " ");
  };

  // Số năm chỉ là kinh nghiệm khi câu nói tới nghề; "đau lưng 5 năm" thì không.
  if (/kinh nghiem|trong nghe|hanh nghe|lam nghe/.test(text)) {
    take(new RegExp(`\\btu\\s+(\\d{1,2})\\s*(?:nam\\s+)?(?:den|toi|-)\\s*(\\d{1,2})\\s*${YEARS}`), (match) => [
      { field: "experience", op: "gte", value: Number(match[1]) },
      { field: "experience", op: "lte", value: Number(match[2]) },
    ]);
    take(new RegExp(`\\b(?:co\\s+)?(?:kinh nghiem\\s+)?(?:(${COMPARE_WORDS})\\s+)?(\\d{1,2})\\s*${YEARS}${TAIL}(?:\\s+kinh nghiem)?\\b`), (match) => [
      { field: "experience", op: compareOf(match[1], match[3], "gte"), value: Number(match[2]) },
    ]);
  }
  take(new RegExp(`\\b(?:(${COMPARE_WORDS})\\s+)?([1-5](?:[.,]\\d)?)\\s*sao${TAIL}\\b`), (match) => [
    { field: "rating", op: compareOf(match[1], match[3], "gte"), value: Number(match[2].replace(",", ".")) },
  ]);
  if (!/\b(?:khoang|tam)\s+\d/.test(text)) {
    take(new RegExp(`\\b${FEE_WORD}tu\\s+${MONEY}\\s*(?:den|toi|-)\\s*${MONEY}(?![\\w])`), (match) => {
      const to = moneyOf(match[3], match[4]);
      const from = moneyOf(match[1], match[2] ?? match[4]);
      return from !== null && to !== null ? [{ field: "fee", op: "gte", value: from }, { field: "fee", op: "lte", value: to }] : null;
    });
    take(new RegExp(`\\b${FEE_WORD}(${COMPARE_WORDS})\\s+${MONEY}(?![\\w])${TAIL}`), (match) => {
      const value = moneyOf(match[2], match[3]);
      return value === null ? null : [{ field: "fee", op: compareOf(match[1], match[4], "lte"), value }];
    });
  }

  let sort: DoctorCriteria["sort"] = null;
  for (const [pattern, field, direction] of SORTS) {
    if (!pattern.test(text)) continue;
    sort ??= { field, direction };
    text = text.replace(pattern, " ");
  }
  return conditions.length || sort ? { conditions, sort, rest: text.replace(/\s+/g, " ").trim() } : null;
};
