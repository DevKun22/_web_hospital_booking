import { foldVietnamese } from "../rules/text-normalizer.js";

// Đối chiếu lời kể với phạm vi khám của từng khoa (danh sách triệu chứng và mô tả do cơ sở nhập, có người duyệt).
// Chỉ kết luận khi tìm thấy căn cứ trong dữ liệu đó; không chọn khoa theo độ giống.

export type DepartmentScope = {
  id: string;
  name: string;
  description: string | null;
  triageDescription: string | null;
  symptomKeywords: string[];
  isTriageFallback: boolean;
};

export type SymptomMatch<T extends DepartmentScope> = {
  department: T;
  /** Triệu chứng đã đối chiếu được với dữ liệu của khoa; rỗng khi chỉ dựa vào việc người được khám là trẻ em. */
  evidence: string[];
};

const FILLERS = new Set(["tôi", "toi", "mình", "minh", "em", "bị", "bi", "hơi", "hoi", "đang", "dang", "rất", "rat", "hay", "cứ", "cu", "ở", "o", "vùng", "vung", "phần", "phan", "bên", "ben"]);
const DEGREE = new Set(["nhiều", "nhieu", "quá", "qua", "dữ", "du"]);
const NEGATIONS = new Set(["không", "khong", "chưa", "chua", "hết", "het", "chẳng", "chang"]);
/** Từ chỉ cảm giác chung: tự nó không nói lên khoa nào. */
const GENERIC = new Set(["đau", "nhức", "mỏi", "mệt", "khó", "chịu", "viêm", "sưng", "bệnh", "khám", "triệu", "chứng"]);
const CHILD_SCOPE = new Set(["trẻ", "bé", "nhi"]);

const wordsOf = (text: string) => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const clausesOf = (text: string) => text.split(/[.,;:!?\n]+/).map(wordsOf).filter((words) => words.length);
const hasAccent = (text: string) => foldVietnamese(text) !== text.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");

/** Cụm triệu chứng có trong lời kể: các từ đứng liền nhau (bỏ từ đệm), không phân biệt trước sau, và không bị phủ định. */
const mentions = (clauses: string[][], phrase: string[], accented: boolean) => {
  if (!phrase.length) return false;
  const form = (word: string) => (accented ? word : foldVietnamese(word));
  const wanted = phrase.map(form);
  const key = [...wanted].sort().join(" ");
  return clauses.some((clause) => {
    const words = clause.map(form).filter((word) => wanted.includes(word) || (!FILLERS.has(word) && !DEGREE.has(word)));
    for (let start = 0; start + wanted.length <= words.length; start += 1) {
      if (words.slice(start, start + wanted.length).sort().join(" ") !== key) continue;
      if (start > 0 && NEGATIONS.has(words[start - 1])) continue;
      return true;
    }
    return false;
  });
};

const ADULT_AGE = 16;
/** Người được khám là trẻ em: gọi thẳng là trẻ, bé, con, hoặc nêu tuổi dưới 16. "Cháu" không tính vì có thể là người nói tự xưng. */
export const isAboutChild = (message: string) => {
  const text = message.normalize("NFC").toLowerCase();
  const age = text.match(/(\d{1,3})\s*(?:tuổi|tuoi)(?!\s*(?:thai))/);
  if (age) return Number(age[1]) < ADULT_AGE;
  if (/\d+\s*(?:tháng|thang)\s*(?:tuổi|tuoi)/.test(text)) return true;
  const source = hasAccent(message) ? text : foldVietnamese(text);
  return (hasAccent(message)
    ? /(^|\s)(trẻ|bé|em bé|con (?:trai |gái )?(?:tôi|mình|em|nhà)|con (?:trai|gái)|cháu nhà|cháu bé)(?=\s|$|[.,?!])/
    : /(^|\s)(tre|be|em be|con (?:trai |gai )?(?:toi|minh|em|nha)|con (?:trai|gai)|chau nha|chau be)(?=\s|$|[.,?!])/
  ).test(source);
};

const isChildDepartment = (department: DepartmentScope) =>
  [department.triageDescription ?? "", ...department.symptomKeywords].some((text) => wordsOf(text).some((word) => CHILD_SCOPE.has(word)));

/**
 * Khoa có căn cứ rõ nhất cho lời kể; null khi không khoa nào có căn cứ hoặc nhiều khoa ngang nhau.
 * `symptoms`: các cụm triệu chứng AI tách ra, dùng để đối chiếu thêm với phần mô tả của khoa.
 */
export const matchSymptoms = <T extends DepartmentScope>(departments: T[], message: string, symptoms: string[] = []): SymptomMatch<T> | null => {
  const child = isAboutChild(message);
  const accented = hasAccent(message);
  const said = clausesOf(message);
  const extracted = symptoms.flatMap(clausesOf);

  const found = departments.flatMap((department) => {
    const forChildren = isChildDepartment(department);
    if (forChildren && !child) return [];
    const evidence = new Set<string>();
    let weight = 0;
    for (const keyword of department.symptomKeywords) {
      const phrase = wordsOf(keyword).filter((word) => !forChildren || (!CHILD_SCOPE.has(word) && word !== "ở"));
      if (mentions(said, phrase, accented) || mentions(extracted, phrase, true)) {
        evidence.add(phrase.join(" "));
        weight += phrase.length;
      }
    }
    const scope = [department.triageDescription, department.description].filter((text): text is string => Boolean(text)).flatMap(clausesOf);
    for (const symptom of extracted) {
      const phrase = symptom.filter((word) => !FILLERS.has(word));
      if (!phrase.some((word) => !GENERIC.has(word)) || evidence.has(phrase.join(" "))) continue;
      if (mentions(scope, phrase, true)) {
        evidence.add(phrase.join(" "));
        weight += phrase.length;
      }
    }
    return evidence.size ? [{ department, evidence: [...evidence], weight, forChildren }] : [];
  });

  // Trẻ em: khoa dành cho trẻ khám mọi vấn đề của trẻ, chỉ nhường khi một chuyên khoa khác có căn cứ còn khoa trẻ em thì không.
  const childDepartment = child ? departments.find(isChildDepartment) : undefined;
  if (childDepartment) {
    const own = found.find((item) => item.department.id === childDepartment.id);
    if (own || !found.some((item) => !item.department.isTriageFallback)) return { department: childDepartment, evidence: own?.evidence ?? [] };
  }

  const specialties = found.filter((item) => !item.department.isTriageFallback);
  const ranked = (specialties.length ? specialties : found).sort((a, b) => b.evidence.length - a.evidence.length || b.weight - a.weight);
  if (!ranked.length) return null;
  if (ranked[1] && ranked[1].evidence.length === ranked[0].evidence.length && ranked[1].weight === ranked[0].weight) return null;
  return { department: ranked[0].department, evidence: ranked[0].evidence };
};

/** Từ mở đầu một lời than; chỉ dùng với câu có dấu vì "dau", "moi" không dấu có nhiều nghĩa. */
const COMPLAINTS = new Set(["đau", "nhức", "mỏi", "viêm", "sưng"]);

/**
 * Triệu chứng tự đọc được từ câu nói, không cần AI: trước hết là các cụm có trong dữ liệu của khoa.
 * `withoutAI`: AI không dùng được thì nhận thêm lời than thông thường ("đau bụng"), để vẫn đưa về khoa đánh giá ban đầu
 * thay vì báo bận. Câu hỏi ("có đau không") và lời phủ định không tính.
 */
export const saidSymptoms = (departments: DepartmentScope[], message: string, withoutAI: boolean): string[] => {
  const evidence = matchSymptoms(departments, message)?.evidence ?? [];
  if (evidence.length || !withoutAI || !hasAccent(message)) return evidence;
  return clausesOf(message).flatMap((words) => {
    const at = words.findIndex((word, index) => COMPLAINTS.has(word) && !NEGATIONS.has(words[index - 1] ?? ""));
    return at < 0 || at + 1 >= words.length || NEGATIONS.has(words[words.length - 1]) ? [] : [words.slice(at, at + 3).join(" ")];
  });
};

const INFO_OPERATIONS = ["ASK_INFORMATION", "ASK_POLICY"];

/**
 * Kể triệu chứng mà không hỏi thêm gì (giá, chính sách...): chỉ đi một đường gợi ý khoa có căn cứ ở trên.
 * Ghép thêm phần tra kho tri thức sẽ ra hai lời gợi ý khoa có thể trái nhau trong cùng một tin.
 */
export const isSymptomOnly = (said: { operation: string; secondaryOperation?: string | null; entities: { symptoms: string[] } }, asksInfo: boolean) => {
  const pair = [said.operation, said.secondaryOperation ?? ""];
  return !asksInfo && said.entities.symptoms.length > 0 && pair.includes("SEARCH_DEPARTMENT") && pair.some((item) => INFO_OPERATIONS.includes(item));
};
