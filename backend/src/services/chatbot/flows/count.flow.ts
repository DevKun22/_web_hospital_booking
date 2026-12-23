import ChatbotContextService from "../chatbot.context.js";
import type { AIChatbotOutput, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import type { SubjectKey } from "../language/lexicon.js";
import type { Understanding } from "../language/understand.js";
import { findByName } from "../retrieval/entity.resolver.js";
import { buildDepartmentResults, buildDoctorResults, buildPackageResults } from "./booking.builders.js";

// Hỏi số lượng bác sĩ, gói khám, chuyên khoa: đếm từ danh mục đang hoạt động, không cần AI.

const COUNTABLE = ["DOCTOR", "PACKAGE", "DEPARTMENT"] as const satisfies readonly SubjectKey[];
type Countable = (typeof COUNTABLE)[number];

const NOUN: Record<Countable, string> = { DOCTOR: "bác sĩ", PACKAGE: "gói khám", DEPARTMENT: "chuyên khoa" };
const NEXT: Record<Countable, string> = {
  DOCTOR: "Quý khách chọn một bác sĩ để xem lịch trống nhé.",
  PACKAGE: "Quý khách mở gói để xem hạng mục nhé.",
  DEPARTMENT: "Quý khách chọn khoa để xem bác sĩ và gói khám nhé.",
};

/** Khoa được hỏi: tên khoa nêu trong câu, hoặc "khoa này" là khoa đang chọn hay vừa nói tới. `undefined` khi không xác định được. */
const scopeOf = <T extends { id: string; name: string }>(heard: Understanding, draft: ChatBookingDraft, departments: T[]): T | null | undefined => {
  if (heard.unknown.length) return findByName(heard.unknown.join(" "), departments, (item) => item.name);
  if (!heard.reference) return null;
  const id = draft.departmentId ?? (draft.focus?.type === "department" ? draft.focus.id : draft.focus?.departmentId);
  return departments.find((item) => item.id === id);
};

class CountFlow {
  /** null: không phải câu hỏi số lượng danh mục, hoặc còn phần chưa hiểu nên để AI xử lý. */
  async answer(heard: Understanding, draft: ChatBookingDraft): Promise<AIChatbotOutput | null> {
    if (!heard.count || heard.general || heard.guessed || heard.acts.length) return null;
    const subjects = COUNTABLE.filter((key) => heard.subjects.includes(key));
    // "Chuyên khoa mắt có mấy bác sĩ": khoa là phạm vi, thứ cần đếm là bác sĩ.
    const subject = subjects.length === 2 && subjects[1] === "DEPARTMENT" ? subjects[0] : subjects.length === 1 ? subjects[0] : undefined;
    if (!subject || heard.subjects.length !== subjects.length) return null;

    const department = scopeOf(heard, draft, await ChatbotContextService.getDepartments());
    if (department === undefined || (subject === "DEPARTMENT" && department)) return null;

    const context = await ChatbotContextService.load(subject === "DOCTOR" ? "DOCTOR_LIST" : subject === "PACKAGE" ? "PACKAGE_LIST" : "DEPARTMENT_LIST", { departmentId: department?.id });
    const build = { DOCTOR: buildDoctorResults, PACKAGE: buildPackageResults, DEPARTMENT: (data: typeof context) => buildDepartmentResults(data) }[subject];
    const results = build(context, department?.id);
    const total = results[0]?.total ?? 0;
    const shown = results[0]?.items.length ?? 0;
    const place = department?.name ?? "Cơ sở khám";
    const more = total > shown ? `Dưới đây là ${shown} ${NOUN[subject]} đầu tiên, Quý khách bấm "Xem tất cả" để xem đủ.` : NEXT[subject];
    const suggestedActions: SuggestedAction[] = department
      ? [{ type: "VIEW_DEPARTMENT", label: `Xem ${department.name}`, payload: { departmentId: department.id, departmentSlug: department.slug } }]
      : [{ type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} }];
    return {
      reply: total ? `${place} hiện có ${total} ${NOUN[subject]}. ${more}` : `${place} hiện chưa có ${NOUN[subject]} nào đang nhận lịch.`,
      intent: subject === "DOCTOR" ? "DOCTOR_LIST" : subject === "PACKAGE" ? "PACKAGE_LIST" : "DEPARTMENT_LIST",
      state: subject === "DOCTOR" ? "CHOOSING_DOCTOR" : subject === "PACKAGE" ? "SUGGESTING_PACKAGE" : "SUGGESTING_DEPARTMENT",
      nextStep: subject === "DOCTOR" ? "CHOOSE_DOCTOR" : subject === "PACKAGE" ? "CHOOSE_PACKAGE" : "CHOOSE_DEPARTMENT",
      confidence: 1,
      draft: department ? { ...draft, focus: { type: "department", id: department.id, name: department.name, departmentId: department.id } } : draft,
      results,
      suggestedActions,
    };
  }
}

export default new CountFlow();
