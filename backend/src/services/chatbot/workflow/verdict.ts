import type { ChatBookingDraft, ChatOperation, AIChatbotOutput, SuggestedAction } from "../chatbot.types.js";
import type { OperationSource } from "../chatbot.trace.js";
import { isAccountTopic, type AccountTopic } from "../account/account.topics.js";
import { intentSpecOf } from "../intent/intent.spec.js";
import { subjectOf } from "../language/lexicon.js";
import { foldVietnamese } from "../rules/text-normalizer.js";
import type { Understanding } from "../language/understand.js";

// Bảng quyết định chung: nơi duy nhất xét có được làm theo điều AI đọc ra hay không.
// Từ điển và AI đọc câu độc lập. Việc đụng tới dữ liệu riêng hoặc xóa lựa chọn chỉ được làm khi cả hai cùng hiểu như nhau;
// chỉ mình AI nghĩ vậy thì hỏi lại. Việc công khai (khoa, bác sĩ, giá, giờ trống) làm theo AI như thường vì sai cũng không lộ gì.

export type Verdict = "DO" | "CONFIRM" | "KEEP";

const isPrivate = (operation: ChatOperation) => {
  const { handler } = intentSpecOf(operation);
  return handler === "ACCOUNT" || handler === "APPOINTMENT";
};

type Seen = { message: string; topics: AccountTopic[]; bookingCode: boolean; state: string | null };

const topicsOf = (operation: ChatOperation, topics: AccountTopic[]): AccountTopic[] => (operation === "LOOKUP_ACCOUNT" ? topics : ["APPOINTMENT"]);

/** Câu có từ gốc của đúng mục AI chọn. Câu có dấu phải khớp cả dấu, để "đổi" không thành "dời", "đón" không thành "đơn". */
const saysHint = (message: string, topics: AccountTopic[]) => {
  const said = message.normalize("NFC").toLowerCase();
  const plain = said === foldVietnamese(said);
  const words = ` ${said.split(/[^\p{L}\p{N}]+/u).join(" ")} `;
  return topics.some((topic) => subjectOf(topic).hints?.some((hint) => words.includes(` ${plain ? foldVietnamese(hint) : hint.normalize("NFC")} `)));
};

/** Từ điển cũng thấy câu nói về lịch hẹn, tài khoản; hoặc đang xem tài khoản và câu nối tiếp không có chữ nào lạ ("đã cấp", "tháng trước"). */
const dictionaryAgrees = (operation: ChatOperation, heard: Understanding, seen: Seen) =>
  seen.bookingCode ||
  heard.subjects.some(isAccountTopic) ||
  heard.acts.some((act) => act === "CANCEL" || act === "RESCHEDULE") ||
  saysHint(seen.message, topicsOf(operation, seen.topics)) ||
  (/^(SHOWING_|AWAITING_)/.test(seen.state ?? "") && heard.cover.length > 0 && !heard.unknown.length && !heard.subjects.length);

export const judge = (
  operation: ChatOperation,
  source: OperationSource | null,
  heard: Understanding,
  seen: Seen,
): Verdict => {
  // Bấm nút là lời nói rõ nhất; quy tắc chắc chắn thì từ điển đã hiểu hết câu.
  if (source === "ACTION" || source === "RULE") return "DO";
  // "Đừng hủy", "không muốn đổi": không bao giờ làm việc người dùng vừa từ chối.
  if ((operation === "CANCEL_APPOINTMENT" && heard.refused.includes("CANCEL")) || (operation === "RESCHEDULE_APPOINTMENT" && heard.refused.includes("RESCHEDULE"))) return "KEEP";
  if (operation === "RESET_FLOW") return heard.talk.includes("RESET") ? "DO" : "CONFIRM";
  return !isPrivate(operation) || dictionaryAgrees(operation, heard, seen) ? "DO" : "CONFIRM";
};

/** Câu hỏi ngắn mà từ điển chắc chắn hiểu, để bấm nút hoặc trả lời "đúng rồi" là làm được ngay. */
const guessesOf = (operation: ChatOperation, topics: AccountTopic[]): { ask: string; label: string; question: string }[] => {
  if (operation === "RESET_FLOW") return [{ ask: "bỏ các lựa chọn và làm lại từ đầu", label: "Làm lại từ đầu", question: "làm lại từ đầu" }];
  if (operation === "CANCEL_APPOINTMENT") return [{ ask: "hủy lịch hẹn", label: "Hủy lịch hẹn", question: "hủy lịch hẹn" }];
  if (operation === "RESCHEDULE_APPOINTMENT") return [{ ask: "đổi lịch hẹn", label: "Đổi lịch hẹn", question: "đổi lịch hẹn" }];
  const asked = topicsOf(operation, topics);
  return (asked.length ? asked : (["TODO"] as AccountTopic[])).slice(0, 3).map((topic) => {
    const title = subjectOf(topic).title;
    return { ask: `xem ${title.toLowerCase()}`, label: `Xem ${title.toLowerCase()}`, question: title };
  });
};

export const confirmOutput = (draft: ChatBookingDraft, operation: ChatOperation, topics: AccountTopic[]): AIChatbotOutput => {
  const guesses = guessesOf(operation, topics);
  const actions: SuggestedAction[] = guesses.map(({ label, question }) => ({ type: "ASK_QUESTION", label, payload: { question } }));
  return {
    reply: `Kun chưa chắc đã hiểu đúng ý. Quý khách muốn ${guesses.map(({ ask }) => ask).join(" hay ")} phải không? Nếu không phải, Quý khách nói rõ hơn một chút giúp Kun nhé.`,
    intent: "UNKNOWN",
    state: "BOOKING_GUIDE",
    nextStep: "SHOW_BOOKING_GUIDE",
    confidence: 0.4,
    draft: guesses.length === 1 ? { ...draft, askedQuestion: guesses[0].question } : draft,
    suggestedActions: [...actions, { type: "VIEW_DEPARTMENTS", label: "Tìm chuyên khoa", payload: {} }],
  };
};
