import type { AIChatbotOutput, ChatbotResultGroup, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import type { NamedItem, NamedKind } from "../language/name-reader.js";
import type { UnclearName } from "../retrieval/entity.resolver.js";
import ChatbotDraftReducer from "../workflow/draft.reducer.js";
import { createOutput, formatDateLabel } from "./booking.builders.js";

// Các câu hỏi lại khi có phần chưa chắc. Mỗi lần chỉ hỏi một điều, kèm nút chọn, và giữ phần đã hiểu.

/** Nhiều hơn chừng này thì không bày nút mà mời mở danh sách. */
const MAX_CHOICES = 3;

const KINDS = {
  department: { noun: "khoa", state: "SUGGESTING_DEPARTMENT", nextStep: "CHOOSE_DEPARTMENT", others: { type: "VIEW_DEPARTMENTS", payload: {} } },
  doctor: { noun: "bác sĩ", state: "CHOOSING_DOCTOR", nextStep: "CHOOSE_DOCTOR", others: { type: "VIEW_DOCTORS", payload: {} } },
  package: { noun: "gói khám", state: "SUGGESTING_PACKAGE", nextStep: "CHOOSE_PACKAGE", others: { type: "VIEW_PACKAGES", payload: {} } },
} as const satisfies Record<NamedKind, { noun: string; state: AIChatbotOutput["state"]; nextStep: AIChatbotOutput["nextStep"]; others: Omit<SuggestedAction, "label"> }>;

const choose = (kind: NamedKind, item: NamedItem, label: string): SuggestedAction => {
  if (kind === "department") return { type: "VIEW_DEPARTMENT", label, payload: { departmentId: item.id } };
  if (kind === "doctor") return { type: "VIEW_DOCTOR", label, payload: { doctorId: item.id, departmentId: item.departmentId } };
  return { type: "VIEW_PACKAGE", label, payload: { packageId: item.id, departmentId: item.departmentId } };
};

/** Tên chưa rõ: nói đúng chỗ chưa chắc và để người dùng chọn. `results` là thẻ bác sĩ khi nhiều người trùng tên. */
export const clarifyNameOutput = ({ kind, heard, status, items }: UnclearName, draft: ChatBookingDraft, results?: ChatbotResultGroup[]): AIChatbotOutput => {
  const { noun, state, nextStep, others } = KINDS[kind];
  const choices = items.length <= MAX_CHOICES ? items : [];
  const only = status === "NEAR" && items.length === 1 ? items[0] : null;
  const title = (item: NamedItem) => (kind === "doctor" ? `bác sĩ ${item.name}` : item.name);
  const day = draft.date ? ` ngày ${formatDateLabel(draft.date)}` : "";
  const cleared = ChatbotDraftReducer.reduce(draft, {}, { clearFields: ["department"] });
  const reply = {
    NEAR: only ? `Kun chưa chắc “${heard}”. Ý Quý khách là ${title(only)}${day && `,${day}`} phải không?` : `Kun chưa chắc “${heard}”. Quý khách muốn khám ${noun} nào${day}?`,
    MANY: `Có ${items.length} ${noun} khớp với “${heard}”. Quý khách chọn đúng ${noun} muốn khám${day} giúp Kun nhé.`,
    SEVERAL: `Kun xem từng ${noun} một. Quý khách muốn xem${day} của ${noun} nào trước?`,
    UNKNOWN: `Kun chưa tìm thấy “${heard}” trong danh sách ${noun} đang khám. Quý khách chọn giúp Kun một ${noun} nhé.`,
  }[status];

  return createOutput({
    reply,
    intent: kind === "doctor" ? "DOCTOR_LIST" : "AVAILABLE_SLOT_LOOKUP",
    state,
    nextStep,
    // Lựa chọn của câu trước không còn đúng ý nữa; mục đang hỏi chỉ được dùng khi người dùng đồng ý.
    draft: { ...cleared, focus: only ? { type: kind, id: only.id, name: only.name, departmentId: only.departmentId, asked: true } : undefined },
    results,
    suggestedActions: [
      ...choices.map((item) => choose(kind, item, only ? `Đúng, ${title(item)}` : title(item))),
      { ...others, label: items.length ? `Chọn ${noun} khác` : `Xem các ${noun}` },
      ...(items.length || kind !== "department" ? [] : [{ type: "ASK_QUESTION" as const, label: "Kể triệu chứng", payload: { question: "Tôi chưa biết nên khám khoa nào" } }]),
    ],
  });
};

/** "Tôi bị đau": hỏi thêm một điều là đau ở đâu, thay vì đưa lời khuyên chung chung. */
export const vagueSymptomOutput = (draft: ChatBookingDraft): AIChatbotOutput =>
  createOutput({
    reply: "Quý khách khó chịu ở đâu và từ bao giờ? Quý khách nói rõ hơn để Kun gợi ý đúng khoa. Nếu đau dữ dội, khó thở hoặc ngất, hãy gọi 115 ngay.",
    intent: "SYMPTOM_TRIAGE",
    state: "SUGGESTING_DEPARTMENT",
    nextStep: "CHOOSE_DEPARTMENT",
    draft,
    suggestedActions: [
      ...["Đau bụng", "Đau họng", "Đau khớp"].map((label) => ({ type: "ASK_QUESTION" as const, label, payload: { question: `Tôi bị ${label.toLowerCase()}` } })),
      { type: "VIEW_DEPARTMENTS", label: "Xem các khoa", payload: {} },
    ],
  });

/** Ngày không có trên lịch ("35/12"): nói rõ và hỏi lại ngày, giữ khoa hoặc bác sĩ đã chọn. */
export const impossibleDateOutput = (said: string, draft: ChatBookingDraft): AIChatbotOutput =>
  createOutput({
    reply: `Ngày ${said} không có trên lịch. Quý khách muốn khám ngày nào?`,
    intent: "AVAILABLE_SLOT_LOOKUP",
    state: "CHOOSING_DATE",
    nextStep: "CHOOSE_DATE",
    draft: { ...draft, date: undefined, timeSlotId: undefined },
    suggestedActions: ["Hôm nay", "Ngày mai", "Ngày kia"].map((label) => ({ type: "ASK_QUESTION" as const, label, payload: { question: `${label} có lịch không` } })),
  });
