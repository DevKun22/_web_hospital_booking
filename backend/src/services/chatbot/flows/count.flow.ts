import ChatbotContextService from "../chatbot.context.js";
import type { AIChatbotOutput, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import type { SubjectKey } from "../language/lexicon.js";
import type { Understanding } from "../language/understand.js";
import type { CatalogSubject } from "../rag/generator.js";
import { findByName } from "../retrieval/entity.resolver.js";
import { buildDepartmentResults, buildDoctorResults, buildPackageResults } from "./booking.builders.js";

// Hỏi số lượng hoặc xin liệt kê bác sĩ, gói khám, chuyên khoa: đọc từ danh mục đang hoạt động, không cần AI.

const COUNTABLE = ["DOCTOR", "PACKAGE", "DEPARTMENT"] as const satisfies readonly (SubjectKey & CatalogSubject)[];
type Countable = CatalogSubject;
const SHOWN = 3;
/** Danh sách ngắn tới mức này thì kể đủ tên trong câu trả lời; dài hơn thì để ở thẻ và nút "Xem tất cả". */
const NAMED_MAX = 15;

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

/** Mục danh mục được hỏi. "Chuyên khoa mắt có mấy bác sĩ": khoa là phạm vi, mục là bác sĩ. */
const catalogSubject = (heard: Understanding): Countable | null => {
  if (heard.general || heard.guessed || heard.acts.length) return null;
  const subjects = COUNTABLE.filter((key) => heard.subjects.includes(key));
  if (heard.subjects.length !== subjects.length) return null;
  return subjects.length === 2 && subjects[1] === "DEPARTMENT" ? subjects[0] : subjects.length === 1 ? subjects[0] : null;
};

/** Thứ cần đếm trong câu hỏi số lượng; null khi câu không hỏi số lượng danh mục. */
export const countedSubject = (heard: Understanding): Countable | null => (heard.count ? catalogSubject(heard) : null);

/** Thứ cần liệt kê; câu còn kèm ngày giờ, giờ trống, giới tính hay người thân thì để luồng khác trả lời. */
export const listedSubject = (heard: Understanding): Countable | null =>
  heard.list && !heard.count && !heard.available && !heard.period && !heard.relative && !heard.latest && !heard.doctorGender ? catalogSubject(heard) : null;

/** Câu có từ hỏi số lượng nhưng từ điển chưa ghép được với mục nào ("khoa nhi được mấy bác"). */
export const soundsLikeCounting = (message: string) => /(^|\s)(mấy|bao nhiêu|đông|số lượng|tổng số)(?=\s|$)/iu.test(message.normalize("NFC"));

class CountFlow {
  /** null: không phải câu hỏi số lượng hay xin danh sách, hoặc còn phần chưa hiểu nên để AI xử lý. */
  async answer(heard: Understanding, draft: ChatBookingDraft): Promise<AIChatbotOutput | null> {
    const listed = listedSubject(heard);
    const subject = countedSubject(heard) ?? listed;
    if (!subject) return null;
    const department = scopeOf(heard, draft, await ChatbotContextService.getDepartments());
    if (department === undefined && heard.reference && !heard.unknown.length) return this.askDepartment(subject, draft);
    if (department === undefined || (subject === "DEPARTMENT" && department)) return null;
    return this.count(subject, department, draft, Boolean(listed));
  }

  /**
   * Câu hỏi số lượng còn phần Kun chưa hiểu: vẫn chỉ nói con số đếm từ danh mục, và nói rõ chưa lọc theo phần còn lại.
   * `departmentName`: tên khoa AI đọc được trong câu.
   */
  async fallback(subject: Countable, departmentName: string | null | undefined, draft: ChatBookingDraft): Promise<AIChatbotOutput> {
    const department = subject === "DEPARTMENT" ? null : (findByName(departmentName, await ChatbotContextService.getDepartments(), (item) => item.name) ?? null);
    const output = await this.count(subject, department, draft);
    return department ? output : { ...output, reply: `Kun chỉ đếm được tổng số, chưa lọc theo chi tiết khác trong câu hỏi. ${output.reply}` };
  }

  /** "Khoa này có mấy bác sĩ" khi chưa nói tới khoa nào: hỏi lại, thẻ khoa đã ghi sẵn số bác sĩ và gói khám. */
  private async askDepartment(subject: Countable, draft: ChatBookingDraft): Promise<AIChatbotOutput> {
    const output = await this.count("DEPARTMENT", null, draft);
    return { ...output, reply: `Quý khách muốn hỏi số ${NOUN[subject]} của khoa nào? Thẻ mỗi khoa bên dưới có ghi số bác sĩ và gói khám.` };
  }

  private async count(subject: Countable, department: { id: string; name: string; slug: string | null } | null, draft: ChatBookingDraft, list = false): Promise<AIChatbotOutput> {
    const context = await ChatbotContextService.load(subject === "DOCTOR" ? "DOCTOR_LIST" : subject === "PACKAGE" ? "PACKAGE_LIST" : "DEPARTMENT_LIST", { departmentId: department?.id });
    const build = { DOCTOR: buildDoctorResults, PACKAGE: buildPackageResults, DEPARTMENT: (data: typeof context, _departmentId?: string, limit?: number) => buildDepartmentResults(data, undefined, limit) }[subject];
    // Câu hỏi chính là con số: thẻ chỉ để xem qua, phần còn lại ở nút "Xem tất cả".
    const results = build(context, department?.id, list ? undefined : SHOWN);
    const total = results[0]?.total ?? 0;
    const shown = results[0]?.items.length ?? 0;
    const place = department?.name ?? "Cơ sở khám";
    const more = total > shown ? `Dưới đây là ${shown} ${NOUN[subject]} đầu tiên, Quý khách bấm "Xem tất cả" để xem đủ.` : NEXT[subject];
    const names = list && total <= NAMED_MAX ? (build(context, department?.id, total)[0]?.items ?? []).map((item) => ("name" in item ? item.name : "")).filter(Boolean) : [];
    const answer = names.length === total ? `: ${names.join(", ")}. ${NEXT[subject]}` : `. ${more}`;
    const suggestedActions: SuggestedAction[] = department
      ? [{ type: "VIEW_DEPARTMENT", label: `Xem ${department.name}`, payload: { departmentId: department.id, departmentSlug: department.slug } }]
      : [{ type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} }];
    return {
      reply: total ? `${place} hiện có ${total} ${NOUN[subject]}${answer}` : `${place} hiện chưa có ${NOUN[subject]} nào đang nhận lịch.`,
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
