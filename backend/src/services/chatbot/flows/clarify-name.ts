import type { AIChatbotOutput, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import type { NamedKind } from "../language/near-names.js";
import type { NamedItem, UnclearName } from "../retrieval/entity.resolver.js";
import ChatbotDraftReducer from "../workflow/draft.reducer.js";
import { createOutput, formatDateLabel } from "./booking.builders.js";

/** Hỏi lại khi không chắc tên: tối đa chừng này lựa chọn, để còn chỗ cho nút chọn mục khác. */
const MAX_CHOICES = 2;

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

/** Người dùng gọi một tên không khớp mục nào: nói rõ là chưa chắc và để họ chọn; ngày, buổi đã nói được giữ lại. */
export const clarifyNameOutput = ({ kind, heard, items }: UnclearName, draft: ChatBookingDraft): AIChatbotOutput => {
  const { noun, state, nextStep, others } = KINDS[kind];
  const choices = items.length <= MAX_CHOICES ? items : [];
  const [only] = choices.length === 1 ? choices : [];
  const day = draft.date ? ` ngày ${formatDateLabel(draft.date)}` : "";
  const cleared = ChatbotDraftReducer.reduce(draft, {}, { clearFields: ["department"] });

  return createOutput({
    reply: only
      ? `Kun chưa chắc “${heard}”. Ý Quý khách là ${only.name}${day && `,${day}`} phải không?`
      : items.length
        ? `Kun chưa chắc “${heard}”. Quý khách muốn khám ${noun} nào${day}?`
        : `Kun chưa tìm thấy “${heard}” trong danh sách ${noun} đang khám. Quý khách chọn giúp Kun một ${noun} nhé.`,
    intent: "AVAILABLE_SLOT_LOOKUP",
    state,
    nextStep,
    // Khoa của câu trước không còn đúng ý nữa; mục đang hỏi chỉ được dùng khi người dùng đồng ý.
    draft: { ...cleared, focus: only ? { type: kind, id: only.id, name: only.name, departmentId: only.departmentId, asked: true } : undefined },
    suggestedActions: [
      ...choices.map((item) => choose(kind, item, only ? `Đúng, ${item.name}` : item.name)),
      { ...others, label: items.length ? `Chọn ${noun} khác` : `Xem các ${noun}` },
      ...(items.length || kind !== "department" ? [] : [{ type: "ASK_QUESTION" as const, label: "Kể triệu chứng", payload: { question: "Tôi chưa biết nên khám khoa nào" } }]),
    ],
  });
};
