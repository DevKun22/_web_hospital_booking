import { foldVietnamese } from "../rules/text-normalizer.js";
import { understand } from "./understand.js";
import { fitOf, hasMark, readWords, type Fit } from "./words.js";

// Đọc tên khoa, bác sĩ, gói khám ngay từ chữ người dùng nói, đối chiếu với danh mục đang có. Chữ trong câu là căn cứ duy nhất:
//   CLEAR   khớp đúng một mục              → dùng luôn
//   NEAR    chỉ nghe gần giống             → hỏi lại
//   MANY    khớp nhiều mục                 → cho chọn
//   UNKNOWN gọi tên nhưng không có mục nào → nói rõ, mời chọn
// Mỗi chữ chỉ thuộc về một nghĩa: chữ thiếu dấu hoặc sai dấu mà từ điển đã hiểu ("có thể", "đặt lịch") thì không còn là tên người.
// Hàm thuần, không đọc DB và không gọi AI.

export type NamedKind = "department" | "doctor" | "package";
export type NamedItem = { id: string; name: string; departmentId?: string };
export type NameCatalog = Record<NamedKind, NamedItem[]>;
export type Mention = { kind: NamedKind; /** Nguyên văn, để nhắc lại trong câu hỏi. */ heard: string; status: "CLEAR" | "NEAR" | "MANY" | "UNKNOWN"; items: NamedItem[] };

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
/** Từ thường gặp trùng âm với tên bác sĩ mà từ điển không có. */
const NOT_GIVEN_NAMES = new Set(["báo", "chỉ", "hiểu", "lần", "dùng", "đúng", "khỏi", "quyền", "hả", "hạ", "yên", "hướng", "tầm", "anh"]);
/** Chữ dùng để hỏi giờ khám ("còn chỗ", "có lịch", "ca nào trống", "rưỡi"), từ điển chung không coi là một mục. */
const SLOT_WORDS = new Set(["h", "g", "phut", "ruoi", "kham", "lich", "cho", "trong", "ranh", "suat", "ca", "buoi", "som", "nhat", "lam", "viec", "truc"]);
/** "Bác sĩ bao nhiêu tuổi", "bác sĩ bao giờ khám" không phải bác sĩ Bảo. */
/** "Tên tôi là Phượng", "bé Thể nhà tôi": tên người khám, không phải tên bác sĩ. */
const SELF_INTRO = new Set(["la", "ten", "be", "con", "chau"]);
const AFTER_TUAN = new Set(["nay", "sau", "toi", "truoc", "nao", "ke"]);
const AFTER_BAO = new Set(["nhieu", "gio", "lau"]);
/** Câu có nói thời gian: "bác Bình mai có khám không" là đang hỏi lịch. */
const TIME_WORDS = new Set(["mai", "nay", "kia", "hom", "ngay", "sang", "trua", "chieu", "toi", "tuan", "thu"]);
const NAME_FILLERS = new Set(["khoa", "chuyen", "goi", "kham", "bac", "si", "bs"]);
const TITLES = ["bác", "cô", "thầy"];
const JOINERS = new Set(["và", "hay", "hoặc", "va", "hoac", "với"]);
const MAX_NAME_WORDS = 4;

const wordsOf = (text: string) => (text.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => word.toLowerCase());
const nameWords = (text: string) => wordsOf(text).filter((word) => !NAME_FILLERS.has(foldVietnamese(word)));

type Closeness = "SAME" | "NEAR" | null;
/**
 * Từ hai chữ trở lên mà chỉ sai dấu vẫn chắc ("da liểu"). Một chữ thì sai dấu là khác nghĩa ("mặt" và "mắt"); chỉ thiếu dấu thì chắc
 * khi có chữ dẫn rõ ("khoa mat", "bac si hung"), còn "bác the" thì chưa.
 */
const closeness = (said: string[], name: string[], clearCue = true): Closeness => {
  if (!said.length || said.length !== name.length) return null;
  const fits = said.map((word, index) => fitOf(word, name[index]));
  if (fits.every(Boolean)) return said.length > 1 || fits[0] === "SAME" || (fits[0] === "BARE" && clearCue) ? "SAME" : "NEAR";
  return said.every((word, index) => soundOf(word) === soundOf(name[index])) ? "NEAR" : null;
};

type Found = { status: "CLEAR" | "NEAR" | "MANY"; items: NamedItem[]; length: number };
const settle = (same: NamedItem[], near: NamedItem[], length: number): Found | null => {
  if (same.length) return { status: same.length === 1 ? "CLEAR" : "MANY", items: same, length };
  if (near.length) return { status: near.length === 1 ? "NEAR" : "MANY", items: near, length };
  return null;
};

/** Khoa, gói: gọi từ chữ đầu ("tim" là tim mạch); đúng hẳn thì chữ ở giữa cũng nhận ("khoa họng"). */
const matchPlace = (said: string[], items: NamedItem[]): Found | null => {
  for (let length = said.length; length > 0; length -= 1) {
    const part = said.slice(0, length);
    const same: NamedItem[] = [];
    const near: NamedItem[] = [];
    for (const item of items) {
      const name = nameWords(item.name);
      const at = name.map((_, start) => closeness(part, name.slice(start, start + length)));
      if (at.includes("SAME")) same.push(item);
      else if (at[0] === "NEAR") near.push(item);
    }
    const whole = same.filter((item) => nameWords(item.name).length === length);
    const found = settle(whole.length === 1 ? whole : same, near, length);
    // Mới khớp một phần tên mà còn chữ thừa ("khoa tổng hợp") thì chưa chắc là mục đó.
    if (found) return length < said.length && found.status === "CLEAR" && whole.length !== 1 ? { ...found, status: "NEAR" } : found;
  }
  return null;
};

/** Bác sĩ: gọi bằng tên, tên đệm và tên, hoặc cả họ tên. Chỉ gọi họ thì không đủ. */
const matchDoctor = (said: string[], items: NamedItem[], clearCue: boolean, isMeant: (fit: Fit | null) => boolean = () => true): Found | null => {
  for (let length = Math.min(said.length, MAX_NAME_WORDS); length > 0; length -= 1) {
    const part = said.slice(0, length);
    const same: NamedItem[] = [];
    const near: NamedItem[] = [];
    for (const item of items) {
      const name = nameWords(item.name).slice(-length);
      if (length === 1 && !isMeant(fitOf(part[0], name[0]))) continue;
      const close = closeness(part, name, clearCue);
      if (close === "SAME") same.push(item);
      else if (close === "NEAR") near.push(item);
    }
    const found = settle(same, near, length);
    if (found) return found;
  }
  return null;
};

/** Mọi tên khoa, bác sĩ, gói được nhắc trong câu, theo thứ tự nói. */
export const readNames = (message: string, catalog: NameCatalog): Mention[] => {
  const { original, spoken: words, words: folded } = readWords(message);
  const { cover, available } = understand(message);
  // "Nhi" trùng từ đệm "nhỉ": chữ viết đúng như trong tên khoa thì vẫn là tên.
  const placeWords = new Set(catalog.department.flatMap((item) => nameWords(item.name)));
  const isStranger = (index: number) =>
    index >= 0 && index < words.length && folded[index] !== "khong" && !NOT_NAMES.has(folded[index]) && !DEPARTMENT_CUES.has(words[index]) && !/^\d+$/.test(words[index]) &&
    (placeWords.has(words[index]) || (!cover[index] && !SLOT_WORDS.has(folded[index])));
  const asksSlot = available || folded.some((word) => TIME_WORDS.has(word));
  const isCapital = (index: number) => /^\p{Lu}/u.test(original[index] ?? "");
  /** Chữ ở vị trí này có đủ căn cứ là tên người không, hay là một chữ thường mà từ điển đã hiểu. */
  const isGivenName = (index: number, saysCo: boolean) => (fit: Fit | null) => {
    if (fit === "SAME" && (hasMark(words[index]) || isCapital(index))) return true;
    if (NOT_GIVEN_NAMES.has(words[index]) || (folded[index] === "bao" && AFTER_BAO.has(folded[index + 1] ?? ""))) return false;
    return fit === "SAME" || fit === "BARE" ? cover[index] < 2 || saysCo : !cover[index];
  };
  const strangers = (start: number) => {
    let end = start;
    while (end < words.length && end - start < MAX_NAME_WORDS && isStranger(end) && !JOINERS.has(words[end])) end += 1;
    return words.slice(start, end);
  };
  const mentions: Mention[] = [];
  const add = (kind: NamedKind, cue: number, end: number, found: Pick<Mention, "status" | "items">) => {
    mentions.push({ kind, heard: original.slice(cue, end).join(" "), status: found.status, items: found.items });
    return end;
  };

  for (let index = 0; index < words.length; index += 1) {
    if (DEPARTMENT_CUES.has(words[index])) {
      const full = catalog.department.find((item) => closeness(words.slice(index + 1, index + 1 + nameWords(item.name).length), nameWords(item.name)) === "SAME");
      const said = full ? words.slice(index + 1, index + 1 + nameWords(full.name).length) : strangers(index + 1);
      if (!said.length) continue;
      const found = matchPlace(said, catalog.department);
      // "Hoa" chỉ là "khoa" nói nhầm khi phần sau giống một khoa thật.
      if (!found && words[index] !== "khoa") continue;
      let end = add("department", index, index + 1 + (found?.status === "CLEAR" ? found.length : said.length), found ?? { status: "UNKNOWN", items: [] });
      while (JOINERS.has(words[end])) {
        const joined = matchPlace(strangers(end + 1), catalog.department);
        if (joined?.status !== "CLEAR") break;
        end = add("department", end + 1, end + 1 + joined.length, joined);
      }
      index = end - 1;
      continue;
    }

    const doctorCue = folded[index] === "bs" ? 1 : folded[index] === "bac" && folded[index + 1] === "si" ? 2 : 0;
    // "Bác Thể", "cô Phượng", "thầy Hùng": chỉ nhận khi đúng là tên một bác sĩ, vì các chữ này còn là cách xưng hô.
    const titleCue = !doctorCue && TITLES.some((title) => ["SAME", "BARE"].includes(fitOf(words[index], title) ?? "")) ? 1 : 0;
    if (doctorCue || titleCue) {
      const cueEnd = index + (doctorCue || titleCue);
      const start = folded[cueEnd] === "ten" ? cueEnd + 1 : cueEnd;
      const after = words.slice(start, start + MAX_NAME_WORDS);
      // "Bác sĩ tuan còn chỗ không" là bác sĩ Tuấn; "bác sĩ tuần sau có khám không" thì là tuần sau.
      const isTuan = folded[start] === "tuan" && !AFTER_TUAN.has(folded[start + 1] ?? "");
      const timeWord = NOT_NAMES.has(folded[start]) && folded[start] !== "mai" && !isTuan && !isCapital(start);
      // "Co" thường là "có": chỉ là "cô" khi sau nó đúng là một cái tên viết rõ.
      const doubtful = Boolean(titleCue) && !hasMark(words[index]);
      const spelled = hasMark(words[start] ?? "") || isCapital(start);
      const onlySpelled = doubtful && folded[index] !== "bac";
      const found = timeWord || (onlySpelled && !spelled) ? null : matchDoctor(after, catalog.doctor, Boolean(doctorCue), (fit) => (!onlySpelled || fit === "SAME") && isGivenName(start, words[index] === "cô")(fit));
      // Một chữ nghe gần giống mà còn chữ lạ theo sau ("bác sĩ thần kinh") thì không phải tên người.
      const loose = found && found.length === 1 && (found.status === "NEAR" || found.items.some((item) => nameWords(item.name).at(-1) !== words[start]));
      if (found && !(loose && isStranger(start + 1))) {
        const guess = found.status === "CLEAR" && found.length === 1 && doubtful && !spelled;
        index = add("doctor", index, start + found.length, guess ? { ...found, status: "NEAR" } : found) - 1;
        continue;
      }
      if (!doctorCue) {
        // "Bác Bình còn giờ không" mà không có bác sĩ Bình: ghi lại để nói rõ, không lặng lẽ đưa lịch của mọi người.
        if (isStranger(start) && (asksSlot || isCapital(start)) && (!onlySpelled || isCapital(start))) index = add("doctor", index, start + strangers(start).length, { status: "UNKNOWN", items: [] }) - 1;
        continue;
      }
      const said = strangers(start);
      if (!said.length) continue;
      // "Bác sĩ da liễu", "bác sĩ tim": tên khoa, không phải tên người.
      const specialty = matchPlace(said, catalog.department);
      if (specialty?.status === "CLEAR" || (specialty && specialty.length > 1)) index = add("department", index, start + specialty.length, specialty) - 1;
      else index = add("doctor", index, start + said.length, { status: "UNKNOWN", items: [] }) - 1;
      continue;
    }

    if (words[index] === "gói" || words[index] === "goi") {
      const start = index + (folded[index + 1] === "kham" ? 2 : 1);
      const found = matchPlace(strangers(start), catalog.package);
      if (found) index = add("package", index, start + found.length, found) - 1;
      continue;
    }

    // Không có chữ dẫn: họ tên đầy đủ của bác sĩ, hoặc tên khoa từ hai chữ bị nói nhầm ("mai da niễu còn giờ không").
    const doctor = catalog.doctor.find((item) => {
      const name = nameWords(item.name).slice(-3);
      return name.length > 1 && closeness(words.slice(index, index + name.length), name) === "SAME";
    });
    if (doctor) {
      index = add("doctor", index, index + nameWords(doctor.name).slice(-3).length, { status: "CLEAR", items: [doctor] }) - 1;
      continue;
    }
    const place = catalog.department.find((item) => {
      const name = nameWords(item.name);
      return name.length > 1 && closeness(words.slice(index, index + name.length), name) === "NEAR";
    });
    if (place) index = add("department", index, index + nameWords(place.name).length, { status: "NEAR", items: [place] }) - 1;
  }

  // Hỏi lịch mà chỉ gọi tên ("Thể có lịch trống không", "chị Phượng còn giờ không"): chữ viết đúng tên một bác sĩ, chưa có nghĩa nào khác thì hỏi lại.
  if (available && !mentions.some((item) => item.kind === "doctor")) {
    const index = words.findIndex((word, at) => hasMark(word) && cover[at] < 1 && !SELF_INTRO.has(folded[at - 1] ?? "") && !isStranger(at - 1) && !isStranger(at + 1) && !NOT_GIVEN_NAMES.has(word) && !mentions.some((item) => item.heard.includes(original[at])) && catalog.doctor.some((item) => nameWords(item.name).at(-1) === word));
    const found = index < 0 ? null : matchDoctor([words[index]], catalog.doctor, false, (fit) => fit === "SAME");
    if (found) add("doctor", index, index + 1, { ...found, status: found.status === "CLEAR" ? "NEAR" : found.status });
  }

  // "Bác sĩ Hùng khoa nhi": khoa đã rõ thì chỉ xét các bác sĩ của khoa đó.
  const department = mentions.filter((item) => item.kind === "department" && item.status === "CLEAR");
  return department.length !== 1
    ? mentions
    : mentions.map((mention) => {
        if (mention.kind !== "doctor" || mention.status !== "MANY") return mention;
        const own = mention.items.filter((item) => item.departmentId === department[0].items[0].id);
        return own.length ? { ...mention, items: own, status: own.length === 1 ? ("CLEAR" as const) : ("MANY" as const) } : mention;
      });
};

/** Sau "bác sĩ" là chữ thường không khớp tên ai: có thể chỉ là lời tả ("bác sĩ giỏi"), khác tên riêng ("bác sĩ Bình", "bác Bình"). */
export const isDescription = (mention: Mention) => {
  const { words } = readWords(mention.heard);
  const saysDoctor = words[0] === "bs" || (words[0] === "bac" && words[1] === "si");
  return saysDoctor && !/^\p{Lu}/u.test(mention.heard.split(" ").at(-1) ?? "");
};

/** Câu sau khi bỏ các tên đã đọc được, để biết phần còn lại Kun có hiểu hết không. */
export const withoutNames = (message: string, mentions: Mention[]) =>
  mentions.reduce((text, { heard }) => text.replace(new RegExp(heard.split(" ").join("[^\\p{L}\\p{N}]+"), "u"), " "), message.normalize("NFC")).trim();

/** Các chữ Kun không hiểu, không tính chữ chỉ ngày giờ (đã có bộ đọc ngày giờ riêng). */
export const strangeWords = (unknown: string[]) => unknown.filter((word) => !NOT_NAMES.has(word) && !SLOT_WORDS.has(word) && !/^\d/.test(word));

/** Tên bác sĩ AI đưa ra có chữ nào thật sự nằm trong câu không; không có thì là AI đoán. */
export const isSaid = (name: string, message: string) => {
  const said = new Set(wordsOf(message).map(foldVietnamese));
  return nameWords(name).some((word) => said.has(foldVietnamese(word)));
};

const VAGUE_SYMPTOM = /^(?:kun oi )?(?:(?:toi|minh|em|con|chau|be|me|bo|ba|ong)(?: (?:toi|minh|em|con))? )?(?:dang |hay |bi |thay |cam thay )*(?:dau|dau qua|met|met qua|kho chiu|om|benh|khong khoe)(?: (?:a|qua|roi|lam))*$/;
/** Chỉ nói đau, mệt mà không nói ở đâu: chưa đủ để gợi ý khoa. */
export const isVagueSymptom = (message: string) => VAGUE_SYMPTOM.test(wordsOf(message).map(foldVietnamese).join(" "));

const YES = /^(dung|dung roi|dung vay|phai|phai roi|chinh xac|vang|da|da dung|da phai|u|uh|um|ok|oke|okay|co)( (a|nhe|do|kun|roi|vay))*$/;
/** Cả câu chỉ để đồng ý với điều Kun vừa hỏi. */
export const isYes = (message: string) => YES.test(wordsOf(message).map(foldVietnamese).join(" "));
