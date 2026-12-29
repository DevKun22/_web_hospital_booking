import { foldVietnamese } from "../rules/text-normalizer.js";
import type { ChatAction, ChatBookingDraft } from "../chatbot.types.js";
import { withoutNames, type Mention, type NamedItem } from "./name-reader.js";
import { understand } from "./understand.js";
import { readWords } from "./words.js";

// Đổi lựa chọn đang có bằng lời nói. Mọi cách nói đều quy về đúng thao tác của nút bấm ("Chọn bác sĩ khác", "Xem ngày khác"),
// nên nói hay bấm cho cùng một kết quả và không phụ thuộc AI. Ba kiểu câu:
//   1. Xin cái khác hoặc chê cái đang chọn: "khoa khác", "đổi bác sĩ", "không phải gói này".
//   2. Bỏ một tên cụ thể: "không khám khoa nhi nữa", "khoa khác ngoài khoa nhi".
//   3. Đổi sang một tên cụ thể: "đổi sang khoa mắt", "ý tôi là khoa mắt", "khoa mắt chứ không phải khoa nhi".

type Field = "department" | "doctor" | "package" | "date" | "slot";
export type ChangeRequest = {
  /** Không có: người dùng hỏi luôn giờ trống của bác sĩ khác, nên bỏ bác sĩ cũ rồi tra giờ. */
  action?: ChatAction;
  /** Mục vừa bị bỏ: không đưa lại trong danh sách ngay sau đó. */
  leftId?: string;
};

const THINGS: Record<Field, string> = {
  department: "(?:chuyen )?khoa",
  doctor: "(?:bac si|bac sy|bs)",
  package: "goi(?: kham)?",
  date: "(?:ngay|hom|lich)(?: kham)?",
  slot: "(?:khung )?(?:gio|buoi|luc)(?: kham)?",
};
const FIELDS = Object.keys(THINGS) as Field[];
const NO = "(?:khong|dung|chua|chang|khoi)";
const CHANGE = "(?:thay doi|doi|thay|chuyen(?= (?:sang|qua))|chon lai|quay lai chon|bo chon|huy chon|bo|xoa|(?:chon )?(?:nham|sai))";
const rx = (source: string) => new RegExp(`(?<= )(?:${source})(?= )`);

const other = (thing: string) => rx(`${thing}(?: (?:nao|gi))? khac(?! (?:nhau|gi|biet|voi|so))`);
const notThis = (thing: string) => rx(`${NO}(?: (?:phai|muon|thich|chon|kham|lay|can|dat|xem|la))* ${thing} (?:nay|do|kia|vua roi)`);
const changeIt = (thing: string) => rx(`${CHANGE}(?: (?:lai|sang|qua))* ${thing}(?: (?:nay|do|kia|da chon))?`);
/** "Đổi người khác", "còn ai khác không": đang nói về bác sĩ, trừ khi là việc của người khác. */
const OTHER_PERSON = rx("(?<! (?:cho|cua|voi|giup) )(?:nguoi|ai) khac");
const CORRECTS = rx("y|khong|thoi|noi|ma|chu|nham");
/** "Không cần đổi khoa nữa": giữ nguyên, không phải xin đổi. */
const KEEPING = rx(`${NO}(?: (?:can|muon|phai|nen))* ${CHANGE}`);
/** "Giữ nguyên khoa này", "vẫn bác sĩ Thể", "cứ gói đó đi". */
const STAYING = rx("(?:giu|van|cu)(?: (?:giu|nguyen|chon|kham|lay|theo))*");
const DROPS_NAME = rx(`${NO}(?: (?:phai|muon|thich|chon|kham|lay|can|dat|la))*(?: nua)|${NO} (?:phai|chon|lay)|bo(?: chon)?|ngoai|tru`);
const TO_NAME = rx(`${CHANGE}(?: (?:lai|sang|qua|thanh|bang))*`);

/** Chữ đệm quanh lời xin đổi, không mang thêm ý nào. */
const GLUE = new Set(
  ("thoi toi em minh con chau muon can cho chon xem doi y roi thay sang qua di nhe nha a voi duoc khong co kun oi hay giup nua lai tim kham dat o la va de thu nao gi may nhung cac vay ban " +
    "ve nay do dang khac them hien nhi ma thi luon kia ha ko vui long minh nghi bay gio chu noi da danh sach y cua").split(" "),
);
const PICK_GLUE = new Set(["a", "nhe", "nha", "di", "chon", "ok", "vay", "da", "cho", "toi", "em", "minh"]);
const isGlue = (text: string) => text.trim().split(/\s+/).every((word) => !word || GLUE.has(word));

const idOf = (draft: ChatBookingDraft, field: Field) =>
  field === "department" ? draft.departmentId : field === "doctor" ? draft.doctorId : field === "package" ? draft.packageId : undefined;

const request = (field: Field, draft: ChatBookingDraft, leftId = idOf(draft, field)): ChangeRequest => {
  if (field === "department") return { action: { type: "VIEW_DEPARTMENTS", payload: {} }, leftId };
  if (field === "package") return { action: { type: "VIEW_PACKAGES", payload: {} }, leftId };
  if (field === "doctor") return { action: { type: "CHANGE_DOCTOR", payload: {} }, leftId };
  return { action: { type: "CHANGE_DATE", payload: {} } };
};

const select = (kind: Mention["kind"], { id, departmentId }: NamedItem): ChatAction => ({
  type: `SELECT_${kind.toUpperCase()}` as ChatAction["type"],
  payload: { [`${kind}Id`]: id, departmentId: kind === "department" ? id : departmentId },
});

/** Có chữ nào gợi ý là xin đổi không. Kiểm nhanh để câu thường không phải đọc tên hai lần. */
export const mayChange = (message: string) => /\b(khac|doi|thay|chuyen|bo|huy|xoa|ngoai|tru|nua|nay|do|kia|phai|nham|sai|lai|y|khong|ko|k|thoi|noi|ma|chu|dung|khoi|giu|van|cu)\b/.test(foldVietnamese(message));

/** Phần còn lại sau khi bỏ tên chỉ là "đổi sang", "chuyển qua". */
export const isOnlyChanging = (said: string) => {
  const text = ` ${readWords(said).words.join(" ")} `;
  return !KEEPING.test(text) && !understand(said).available && TO_NAME.test(text) && isGlue(text.replace(TO_NAME, " "));
};

/** Cả câu chỉ để xin giữ nguyên lựa chọn ("không cần đổi khoa nữa", "giữ nguyên bác sĩ Thể"): không làm gì thêm. */
export const isKeepingChoice = (message: string, mentions: Mention[], draft: ChatBookingDraft): boolean => {
  const names = mentions.filter((item) => item.status === "CLEAR");
  // Nhắc tên khác với nơi đang chọn thì không phải giữ nguyên.
  if (names.some((item) => idOf(draft, item.kind) !== item.items[0].id)) return false;
  const text = ` ${readWords(names.length ? withoutNames(message, names) : message).words.join(" ")} `;
  const keeping = [KEEPING, STAYING].find((pattern) => pattern.test(text));
  if (!keeping || understand(message).available) return false;
  const rest = FIELDS.reduce((left, field) => left.replace(rx(`${THINGS[field].replace("|lich", "")}(?: (?:nay|do|kia))?`), " "), text.replace(keeping, " "));
  const aboutChoice = names.length > 0 || rest !== text.replace(keeping, " ") || FIELDS.some((field) => idOf(draft, field));
  return aboutChoice && isGlue(rest.replace(/ dau (?=$)/, " "));
};

/** Kun đang mời chọn mà người dùng chỉ gõ đúng một tên ("khoa mắt"): như bấm chọn tên đó. */
export const readPick = (message: string, names: Mention[]): ChangeRequest | null =>
  names.length === 1 && names[0].status === "CLEAR" && !readWords(withoutNames(message, names)).words.some((word) => !PICK_GLUE.has(word))
    ? { action: select(names[0].kind, names[0].items[0]) }
    : null;

/**
 * @param saysTime câu có nói ngày, giờ hoặc buổi.
 * @param choosing Kun đang mời chọn ngày, giờ: lúc này "đổi giờ" là đổi giờ đang chọn, không phải đổi lịch hẹn đã đặt.
 */
export const readChange = (message: string, mentions: Mention[], draft: ChatBookingDraft, saysTime: boolean, choosing: boolean): ChangeRequest | null => {
  // "Nhầm khoa rồi", "xóa khoa đã chọn": "rồi", "đã" không phải tên khoa. Tên thật mà chưa rõ thì còn chữ lạ nên không thành lời xin đổi.
  const names = mentions.filter((item) => item.status === "CLEAR" || item.status === "MANY");
  const said = names.length ? withoutNames(message, names) : message;
  // "Chuyển khoa" là đổi, "chuyên khoa" là tên gọi: chỉ phân biệt được khi còn dấu.
  const { words, spoken } = readWords(said);
  const text = ` ${words.map((word, index) => (spoken[index] === "chuyển" ? "doi" : word)).join(" ")} `;
  if (KEEPING.test(text)) return null;

  if (names.length) {
    // "Khoa nhi còn giờ không", "đổi sang khoa mắt mai còn chỗ không": đang hỏi giờ trống, luồng tra giờ tự theo tên mới.
    if (saysTime || understand(message).available) return null;
    if (names.some((item) => item.status !== "CLEAR" || item.kind !== names[0].kind)) return null;
    if (names.length === 2) {
      // "Khoa mắt chứ không phải khoa nhi": lấy cái không bị phủ định.
      const whole = readWords(message).words.join(" ");
      const refused = names.filter((item) => new RegExp(`${NO} (?:phai|chon|kham) ${readWords(item.heard).words.join(" ")}(?: |$)`).test(whole));
      const kept = names.find((item) => item !== refused[0]);
      return refused.length === 1 && kept && isGlue(text.replace(DROPS_NAME, " ")) ? { action: select(kept.kind, kept.items[0]) } : null;
    }
    if (names.length > 2) return null;
    const { kind, items } = names[0];
    const chosen = idOf(draft, kind);
    if (chosen && chosen !== items[0].id && CORRECTS.test(text) && !/ co | nua /.test(text) && isGlue(text)) return { action: select(kind, items[0]) };
    const drops = DROPS_NAME.exec(text);
    // "Khoa khác ngoài khoa nhi": bỏ cả cụm "khoa khác" rồi mới xét phần còn lại.
    if (drops && isGlue(FIELDS.reduce((rest, field) => rest.replace(other(THINGS[field]), " "), text.replace(DROPS_NAME, " ")))) return request(kind, draft, items[0].id);
    if (TO_NAME.test(text) && isGlue(text.replace(TO_NAME, " "))) return { action: select(kind, items[0]) };
    return null;
  }

  for (const field of FIELDS) {
    const thing = THINGS[field];
    const timing = field === "date" || field === "slot";
    if (timing && saysTime) continue;
    if (timing && !choosing && !draft.doctorId && !draft.departmentId && !draft.packageId) continue;
    const plain = [other(thing), notThis(thing)].find((pattern) => pattern.test(text));
    if (plain) {
      const rest = text.replace(plain, " ").replace(notThis(thing), " ");
      if (isGlue(rest)) return request(field, draft);
      // "Khoa này đông quá, cho tôi khoa khác": phần còn lại chỉ là lý do, không hỏi thêm điều gì. Ngày giờ thì để bộ đọc ngày giờ xử lý.
      const heard = understand(rest);
      const onlyReason = !heard.general && !heard.available && !heard.count && !heard.acts.length && !heard.talk.length &&
        heard.subjects.every((key) => key === "DOCTOR" || key === "DEPARTMENT" || key === "PACKAGE");
      if (field === "doctor" && (heard.available || saysTime) && !heard.general && draft.departmentId) return { leftId: draft.doctorId };
      if (onlyReason && !timing) return request(field, draft);
      continue;
    }
    if ((!timing || choosing) && changeIt(thing).test(text) && isGlue(text.replace(changeIt(thing), " "))) return request(field, draft);
  }
  if (draft.doctorId && OTHER_PERSON.test(text)) {
    const heard = understand(text.replace(OTHER_PERSON, " "));
    if (!heard.general && !heard.acts.length && !heard.talk.length && heard.subjects.every((key) => key === "DOCTOR")) return heard.available || saysTime ? { leftId: draft.doctorId } : request("doctor", draft);
  }
  // "Thôi không chọn gói nữa, khám theo bác sĩ thôi".
  if (draft.packageId && rx(`${NO}(?: (?:muon|chon|kham|lay|theo|can))* ${THINGS.package} nua`).test(text)) {
    return { action: { type: "VIEW_DOCTORS", payload: { serviceMode: "DOCTOR_ONLY" } } };
  }
  return null;
};
