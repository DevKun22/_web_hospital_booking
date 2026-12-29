import type { ChatOperation } from "../chatbot.types.js";
import { fitOf, readWords, type Words } from "./words.js";
import { AVAILABILITY, isAmbiguous, PHRASES, subjectOf, type Act, type Period, type Phrase, type SubjectKey, type Tag, type Talk } from "./lexicon.js";

// Bộ hiểu câu duy nhất của Kun, chạy ngay khi nhận câu hỏi (sau bước che thông tin cá nhân và rào cấp cứu):
//   1. Làm sạch: tách từ, đưa từ đồng nghĩa về một từ ("đợi" thành "chờ"), bỏ dấu.
//   2. Đối chiếu từ điển: cụm dài nhất thắng, mỗi từ chỉ thuộc một cụm.
//   3. Từ còn dư nằm cạnh mục đã rõ thì thử cụm nghe gần giống (lệch một chữ cái), đánh dấu là đoán.
//   4. Quyết định: chắc thì làm luôn, không chắc thì để AI hiểu, AI lỗi thì dùng chính kết quả này.
// Rào cấp cứu, bộ đọc ngày giờ và bộ che thông tin cá nhân là các bước riêng, cố ý không gộp.

export type Understanding = {
  subjects: SubjectKey[];
  /** Trạng thái theo từng mục. */
  statuses: { subject: SubjectKey; key: string }[];
  acts: Act[];
  /** Việc người dùng nói là KHÔNG muốn làm. */
  refused: Act[];
  talk: Talk[];
  period: Period | null;
  relative: boolean;
  aboutMe: boolean;
  reference: boolean;
  /** Hỏi quy định, cách làm hoặc báo lỗi, không phải xin xem dữ liệu. */
  general: boolean;
  /** Hỏi số lượng ("có mấy bác sĩ"). */
  count: boolean;
  /** Xin liệt kê danh mục ("có những khoa nào"). */
  list: boolean;
  /** Chỉ hỏi mục gần nhất. "3 hóa đơn gần nhất" thì không: người dùng muốn nhiều hơn một. */
  latest: boolean;
  /** Hỏi còn giờ trống, còn chỗ, bác sĩ có rảnh không. */
  available: boolean;
  /** Muốn tìm bác sĩ theo giới tính. Hồ sơ bác sĩ không ghi giới tính nên chỉ dùng để nói rõ là chưa lọc được, không đoán theo tên. */
  doctorGender: boolean;
  /** Từ không có trong từ điển. */
  unknown: string[];
  /** Theo từng chữ trong câu: độ dài cụm từ điển đã hiểu chữ đó, 0 là chưa hiểu, 0.5 là mới đoán theo âm gần giống. */
  cover: number[];
  /** Có cụm được hiểu nhờ nghe gần giống. */
  guessed: boolean;
};

type Heard = Words;

/** Hai từ lệch đúng một chữ cái (thêm, bớt hoặc thay). */
const oneLetterApart = (a: string, b: string) => {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return Math.max(a.length, b.length) - start - end === 1;
};

const GUESS_MIN_LETTERS = 3;
const KNOWN_WORDS = new Set(PHRASES.flatMap((phrase) => phrase.words));
const matchesAt = ({ words, spoken, accented }: Heard, index: number, phrase: Phrase) => {
  if (!phrase.words.every((word, offset) => words[index + offset] === word)) return false;
  // Cụm dễ nhầm: chữ nào có gõ dấu thì phải đúng dấu, chữ thiếu dấu vẫn nhận ("con tôi", "con toi").
  if (!phrase.spoken) return true;
  const said = spoken.slice(index, index + phrase.words.length);
  if (accented && phrase.spoken.has(said.join(" "))) return true;
  return !isAmbiguous(phrase) && [...phrase.spoken].some((form) => form.split(" ").every((word, offset) => fitOf(said[offset], word) !== null && fitOf(said[offset], word) !== "MARK"));
};

/** Cụm nghe gần giống: đúng một từ lệch một chữ cái, và từ đó không phải từ Kun đã biết ("chuyển khoản" không thành "chuyên khoa"). */
const soundsLike = (words: string[], index: number, phrase: Phrase) => {
  if (phrase.words.length < 2) return false;
  let different = 0;
  for (const [offset, word] of phrase.words.entries()) {
    const heard = words[index + offset];
    if (heard === word) continue;
    if (!heard || KNOWN_WORDS.has(heard) || word.length < GUESS_MIN_LETTERS || !oneLetterApart(heard, word)) return false;
    different += 1;
  }
  return different === 1;
};

const isTag = <T extends Tag["type"]>(type: T) => (tag: Tag): tag is Extract<Tag, { type: T }> => tag.type === type;

/** Phủ định giữa câu ("tôi không đăng nhập được") đổi hẳn ý; "không" cuối câu chỉ là từ hỏi. */
const hasNegation = (words: string[]) => words.some((word, index) => word === "khong" && index < words.length - 1 && !["a", "nhi", "vay", "the", "kun", "ban"].includes(words[index + 1]));

/** "Đừng hủy", "không muốn đổi": lời phủ định đứng ngay trước việc, chỉ cách các từ như "muốn", "cần". */
const NEGATIVE_WORDS = new Set(["khong", "dung", "khoi", "chua"]);
const WISH_WORDS = new Set(["muon", "can", "dinh", "phai", "co", "tu", "bao", "gio", "ai"]);
/** Số viết bằng chữ đã bỏ dấu; "ba", "nam" trùng từ khác nên không tính. */
const NUMBER_WORDS = new Set(["hai", "bon", "sau", "bay", "muoi"]);
const isRefused = (words: string[], index: number) => {
  let before = index - 1;
  while (before >= 0 && WISH_WORDS.has(words[before])) before -= 1;
  return before >= 0 && NEGATIVE_WORDS.has(words[before]);
};

/** "Nữ", "nam" nói về người khám hoặc chuyên ngành ("phụ nữ", "khám cho nam", "nam khoa", "Việt Nam"), không nói về bác sĩ. */
const NOT_DOCTOR_BEFORE = new Set(["phu", "cho", "benh", "sinh", "viet", "mien", "phia"]);
const NOT_DOCTOR_AFTER = new Set(["hoc", "kinh"]);
/** "Bác sĩ nam khoa" là chuyên ngành; "bác sĩ nữ khoa sản" thì "khoa" thuộc tên khoa đứng sau. */
const AFTER_SPECIALTY = new Set(["", "gioi", "tot", "nao", "khong", "o"]);
/** Vị trí từ chỉ giới tính của bác sĩ: đứng sau "bác sĩ" ("bác sĩ da liễu nữ") hoặc ngay trước ("nữ bác sĩ"); -1 khi không hỏi. */
const doctorGenderAt = ({ words, spoken, accented }: Heard, message: string) => {
  const original = message.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
  const doctor = words.findIndex((word, index) => (word === "bac" && words[index + 1] === "si") || word === "bs");
  if (doctor < 0) return -1;
  return words.findIndex((word, index) => {
    if (word !== "nu" && word !== "nam") return false;
    // "Năm" là số hoặc năm tháng; "Nam" viết hoa là tên người.
    if (accented && spoken[index] !== "nữ" && spoken[index] !== word) return false;
    if (word === "nam" && original[index] === "Nam") return false;
    if (index < doctor) return index === doctor - 1;
    return !NOT_DOCTOR_BEFORE.has(words[index - 1]) && !NOT_DOCTOR_AFTER.has(words[index + 1] ?? "") && !(words[index + 1] === "khoa" && AFTER_SPECIALTY.has(words[index + 2] ?? "")) && !/^\d+$/.test(words[index - 1]);
  });
};

/** Giới tính bác sĩ được hỏi trong câu ("bác sĩ da liễu nữ"), dùng chung cho Kun và ô tìm kiếm; null khi không hỏi. */
export const askedDoctorGender = (message: string): "MALE" | "FEMALE" | null => {
  const heard = readWords(message);
  const index = doctorGenderAt(heard, message);
  if (index < 0) return null;
  return heard.words[index] === "nu" ? "FEMALE" : "MALE";
};

export const understand = (message: string): Understanding => {
  const heard = readWords(message);
  const { words } = heard;
  const tags: Tag[] = [];
  const free: number[] = [];
  const fillers = new Set<number>();
  const refused = new Set<Act>();
  const cover: number[] = words.map(() => 0);
  for (let index = 0; index < words.length; ) {
    const phrase = PHRASES.find((item) => matchesAt(heard, index, item));
    if (phrase) {
      tags.push(...phrase.tags);
      cover.fill(phrase.words.length, index, index + phrase.words.length);
      if (isRefused(words, index)) for (const tag of phrase.tags.filter(isTag("act"))) refused.add(tag.key);
      // Từ đệm một chữ vẫn có thể là phần đầu của một cụm nghe nhầm ("chờ" + "hoàng").
      if (phrase.words.length === 1 && phrase.tags.every((tag) => tag.type === "filler")) {
        free.push(index);
        fillers.add(index);
      }
      index += phrase.words.length;
    } else {
      free.push(index);
      index += 1;
    }
  }

  let guessed = false;
  let unknown = free.filter((index) => !fillers.has(index));
  const named = () => new Set(tags.filter(isTag("subject")).map((tag) => tag.key));
  for (const index of [...unknown]) {
    const subjects = named();
    const candidate = PHRASES.find((phrase) => {
      const useful = phrase.tags.some((tag) => (subjects.size ? tag.type === "status" && subjects.has(tag.subject) : tag.type === "subject"));
      return useful && phrase.words.some((_, offset) => {
        const start = index - offset;
        const span = phrase.words.map((__, step) => start + step);
        return start >= 0 && span.every((position) => free.includes(position)) && soundsLike(words, start, phrase);
      });
    });
    if (!candidate) continue;
    tags.push(...candidate.tags);
    cover[index] = 0.5;
    unknown = unknown.filter((position) => position !== index);
    guessed = true;
  }

  const statuses = tags.filter(isTag("status")).map(({ subject, key }) => ({ subject, key }));
  const subjects = [...named()];
  // Chỉ nói trạng thái riêng của một mục ("tôi còn phải trả gì") là đã đủ biết mục đó; trạng thái chung ("đã hủy") thì chưa.
  if (!subjects.some((key) => subjectOf(key).group === "ACCOUNT")) {
    for (const status of statuses) {
      if (statuses.filter((item) => item.key === status.key).length === 1 && status.subject === "INVOICE" && !subjects.includes("INVOICE")) subjects.push("INVOICE");
    }
  }
  const gender = doctorGenderAt(heard, message);
  // Đã hiểu từ này nên không còn là chữ lạ; "nam hay nữ" thì hiểu cả hai.
  if (gender >= 0) words.forEach((word, index) => { if (word === "nu" || word === "nam") cover[index] ||= 1; });
  if (gender >= 0) unknown = unknown.filter((index) => !["nu", "nam"].includes(words[index]));
  const has = (type: Tag["type"]) => tags.some((tag) => tag.type === type);
  const negated = hasNegation(words);
  return {
    subjects,
    statuses: statuses.filter((status) => subjects.includes(status.subject)),
    acts: [...new Set(tags.filter(isTag("act")).map((tag) => tag.key))],
    refused: [...refused],
    talk: [...new Set(tags.filter(isTag("talk")).map((tag) => tag.key))],
    period: tags.find(isTag("period"))?.key ?? null,
    relative: has("relative"),
    aboutMe: has("me") || has("relative"),
    reference: has("reference"),
    general: has("general"),
    count: has("count"),
    list: has("list"),
    latest: has("latest") && !words.some((word) => /^\d+$/.test(word) || NUMBER_WORDS.has(word)),
    available: AVAILABILITY.some((phrase) => ` ${words.join(" ")} `.includes(` ${phrase} `)),
    doctorGender: gender >= 0,
    unknown: unknown.map((index) => words[index]).filter((word) => word !== "khong" || negated),
    cover,
    guessed,
  };
};

/** Chữ đệm quanh lời xin giữ lịch: "không đổi nữa đâu", "thôi khỏi hủy", "lịch đã đặt". */
const KEEPING_FILLERS = new Set([...NEGATIVE_WORDS, "nua", "dau", "thoi", "da"]);
const STAYING_WORDS = new Set(["giu", "nguyen", "van", "cu", "lich", "da"]);

/**
 * Cả câu chỉ để xin giữ lịch hẹn: nói không hủy, không đổi ("không cần đổi lịch hẹn nữa") hoặc xin giữ nguyên ("vẫn giữ lịch hẹn đó").
 * Không việc nào được làm. "Giữ lịch cho tôi" không tính vì có thể là xin giữ chỗ.
 */
export const isKeepingAppointment = (u: Understanding) => {
  if (u.general || u.available || !u.subjects.every((key) => key === "APPOINTMENT")) return false;
  if (u.refused.length) {
    const placed = u.unknown.includes("da");
    return (
      u.acts.every((act) => (act === "BOOK" ? placed : act === "CANCEL" || act === "RESCHEDULE") && (act === "BOOK" || u.refused.includes(act))) &&
      u.unknown.every((word) => KEEPING_FILLERS.has(word))
    );
  }
  const staying = u.unknown.includes("giu") && ["nguyen", "van", "cu"].some((word) => u.unknown.includes(word));
  const aboutAppointment = u.subjects.length > 0 || u.unknown.includes("lich");
  return staying && aboutAppointment && !u.acts.length && !u.period && u.unknown.every((word) => STAYING_WORDS.has(word));
};

/**
 * AI hay lẫn "tìm bác sĩ" với "hỏi giờ trống". Có ngày giờ thì phải tra giờ trống; chỉ hỏi bác sĩ nào, không nói ngày giờ hay còn chỗ,
 * thì đưa danh sách bác sĩ. Đã nêu tên bác sĩ thì giữ ý AI đọc được.
 */
export const settleDoctorOrSlot = (operation: ChatOperation, heard: Understanding, said: { time: boolean; doctorName: boolean }): ChatOperation => {
  // Kho tri thức không có giới tính bác sĩ: đưa danh sách kèm lời nói rõ, không để AI suy từ tên.
  if (operation === "ASK_INFORMATION" && heard.doctorGender) return said.time ? "SEARCH_SLOT" : "SEARCH_DOCTOR";
  if (operation === "SEARCH_DOCTOR" && said.time) return "SEARCH_SLOT";
  const onlyDoctor = heard.subjects.includes("DOCTOR") && !heard.available && !heard.acts.includes("BOOK") && !said.time && !said.doctorName;
  return operation === "SEARCH_SLOT" && onlyDoctor ? "SEARCH_DOCTOR" : operation;
};

/** Câu chỉ để hỏi giờ khám: có nói ngày giờ hoặc hỏi còn chỗ, không kèm việc hay mục nào khác. */
export const asksForSlot = (u: Understanding, saysTime: boolean, side: readonly SubjectKey[] = []) => {
  // Kèm ý phụ ("còn giờ không, khám bao nhiêu tiền") thì phải hỏi rõ còn chỗ; chỉ nói ngày thì có thể đang hỏi riêng ý phụ.
  const extra = u.subjects.filter((key) => side.includes(key));
  const acts = extra.includes("ADDRESS") ? u.acts.filter((act) => act !== "WHERE") : u.acts;
  return (extra.length ? u.available : saysTime || u.available) &&
  (!u.general || extra.includes("PRICE")) && !u.refused.length && !acts.length && !u.statuses.length && !u.count && !u.aboutMe && !u.latest && !u.doctorGender &&
  u.subjects.every((key) => key === "DOCTOR" || key === "DEPARTMENT" || key === "APPOINTMENT" || extra.includes(key));
};

export type Decision = {
  operation: ChatOperation;
  /** Mục liên quan: dữ liệu tài khoản cần đọc hoặc màn cần mở. */
  subjects: SubjectKey[];
  /** Chắc chắn: làm luôn, không cần AI. Không chắc: chỉ dùng khi AI không trả lời được. */
  sure: boolean;
};

const inGroup = (subjects: SubjectKey[], group: string) => subjects.filter((key) => subjectOf(key).group === group);

/** Quyết định từ kết quả hiểu câu; null khi bộ quy tắc không đủ căn cứ. */
export const decide = (u: Understanding): Decision | null => {
  const complete = !u.unknown.length;
  const plain = complete && !u.general;
  const account = inGroup(u.subjects, "ACCOUNT");

  // Nói với chính trợ lý, không kèm mục nào.
  if (complete && !u.subjects.length && !u.acts.length) {
    if (u.talk.includes("RESET")) return { operation: "RESET_FLOW", subjects: [], sure: true };
    if (u.talk.includes("ABILITY")) return { operation: "ASK_CAPABILITIES", subjects: [], sure: true };
    if (u.talk.includes("GREETING")) return { operation: "GREETING", subjects: [], sure: true };
  }

  // Hỏi quy định, cách làm hoặc báo lỗi thuộc kho tri thức: để AI và phần tra tri thức trả lời.
  if (u.general) return null;

  // Nói không muốn làm một việc thì không bao giờ làm việc đó: để AI đọc cả câu.
  if (u.refused.length) return null;

  // Việc thay đổi lịch: bộ quy tắc chỉ làm đường lùi, và luôn còn bước xác nhận.
  if (!u.guessed && u.acts.includes("CANCEL") && (account.includes("APPOINTMENT") || (!u.subjects.length && u.aboutMe))) {
    return { operation: "CANCEL_APPOINTMENT", subjects: ["APPOINTMENT"], sure: false };
  }
  if (!u.guessed && u.acts.includes("RESCHEDULE")) return { operation: "RESCHEDULE_APPOINTMENT", subjects: ["APPOINTMENT"], sure: false };
  // Đặt lịch mới còn kèm khoa, bác sĩ, ngày giờ: để AI và luồng đặt lịch đọc.
  if (u.acts.includes("CANCEL") || u.acts.includes("BOOK")) return null;

  // Xin nút, trang, đường dẫn hoặc xin đăng nhập.
  const screens = u.subjects.filter((key) => key === "LOGIN" || subjectOf(key).screen);
  const onlyScreen = u.subjects.length === 1 && screens.length === 1;
  if (u.acts.includes("OPEN") || (onlyScreen && (u.acts.includes("WHERE") || u.subjects.includes("LOGIN")))) {
    return u.unknown.includes("khong") ? null : { operation: "OPEN_SCREEN", subjects: screens, sure: plain && onlyScreen };
  }

  // Dữ liệu tài khoản: gọi tên mục là đủ; có chữ lạ thì phải nói về chính mình.
  if (account.length && !u.subjects.includes("BOOKING")) {
    const sure = plain && !u.acts.length && account.length === u.subjects.length;
    if (!sure && !u.aboutMe && !u.statuses.length) return null;
    const plainAppointments = account.length === 1 && account[0] === "APPOINTMENT" && !u.statuses.length && !u.period && !u.relative && !u.latest;
    return { operation: plainAppointments ? "LOOKUP_APPOINTMENT" : "LOOKUP_ACCOUNT", subjects: account, sure };
  }

  // Gọi tên một mục công khai.
  if (u.subjects.length === 1 && plain && !u.period && !u.relative && !u.reference && !u.guessed) {
    const def = subjectOf(u.subjects[0]);
    if (def.operation) return { operation: def.operation, subjects: u.subjects, sure: true };
    if (def.group === "INFO") return { operation: "ASK_INFORMATION", subjects: u.subjects, sure: true };
    if (def.screen) return { operation: "OPEN_SCREEN", subjects: u.subjects, sure: true };
  }
  // Hỏi số lượng kèm tên khoa hoặc "khoa này": đếm ở flows/count.flow.ts; không đếm được thì ít nhất cũng đưa danh sách.
  const counted = u.count && !u.guessed ? u.subjects.find((key) => key === "DOCTOR" || key === "PACKAGE" || key === "DEPARTMENT") : undefined;
  if (counted) return { operation: subjectOf(counted).operation!, subjects: [counted], sure: false };
  return null;
};
