import ChatbotContextService, { type ChatbotContext } from "../chatbot.context.js";
import type { AIChatbotOutput, ChatBookingDraft } from "../chatbot.types.js";
import { readDoctorCriteria, type Compare, type DoctorCondition, type DoctorCriteria, type DoctorField } from "../language/doctor-filters.js";
import { understand, type Understanding } from "../language/understand.js";
import { findByName } from "../retrieval/entity.resolver.js";
import { buildDoctorResults } from "./booking.builders.js";

// Tìm bác sĩ theo số năm kinh nghiệm, giá khám, số sao: lọc trên hồ sơ bác sĩ đang nhận lịch, không để AI tự chọn.

type Doctor = ChatbotContext["doctors"][number];
type Scope = { id: string; name: string } | null;

const SHOWN = 6;
/** Chữ nối trong câu tìm bác sĩ, không thu hẹp danh sách. */
const GLUE = new Set(["kham", "duoc", "nhat", "gia", "phi", "tien", "kinh", "nghiem", "kiem", "co", "va", "ma", "nhung", "chuyen", "ve", "khoa", "benh"]);
/** "Tìm bác sĩ" là động từ, "khám tim" là chuyên khoa: chỉ bỏ "tìm" khi đứng ngay trước "bác sĩ". */
const FIND_VERB = /\btim(?:\s+(?:giup|cho|toi|minh|em|mot|cac|nhung))*\s+(?=bac si|bs)/g;

const valueOf = (doctor: Doctor, field: DoctorField): number | null => {
  if (field === "experience") return doctor.experience ?? null;
  if (field === "fee") return doctor.consultationFee || null;
  return doctor.rating?.count ? doctor.rating.average : null;
};
const TEST: Record<Compare, (value: number, wanted: number) => boolean> = {
  gt: (value, wanted) => value > wanted,
  gte: (value, wanted) => value >= wanted,
  lt: (value, wanted) => value < wanted,
  lte: (value, wanted) => value <= wanted,
  eq: (value, wanted) => value === wanted,
};
const matches = (doctor: Doctor, { field, op, value }: DoctorCondition) => {
  const own = valueOf(doctor, field);
  return own !== null && TEST[op](own, value);
};

const COMPARE_LABEL: Record<Compare, string> = { gt: "trên", gte: "từ", lt: "dưới", lte: "không quá", eq: "đúng" };
const describe = ({ field, op, value }: DoctorCondition) => {
  if (field === "experience") return `${COMPARE_LABEL[op]} ${value} năm kinh nghiệm`;
  if (field === "fee") return `giá khám ${COMPARE_LABEL[op]} ${value.toLocaleString("vi-VN")} đ`;
  return `đánh giá ${COMPARE_LABEL[op]} ${value.toLocaleString("vi-VN")} sao`;
};
const SORT_LABEL: Record<DoctorField, Record<"asc" | "desc", string>> = {
  experience: { asc: "kinh nghiệm ít đến nhiều", desc: "kinh nghiệm nhiều đến ít" },
  fee: { asc: "giá khám thấp đến cao", desc: "giá khám cao đến thấp" },
  rating: { asc: "đánh giá thấp đến cao", desc: "đánh giá cao đến thấp" },
};

const sortOf = (criteria: DoctorCriteria): NonNullable<DoctorCriteria["sort"]> => {
  if (criteria.sort) return criteria.sort;
  const { field } = criteria.conditions[0];
  return { field, direction: field === "fee" ? "asc" : "desc" };
};
const sorted = (doctors: Doctor[], { field, direction }: NonNullable<DoctorCriteria["sort"]>) =>
  doctors
    .filter((doctor) => valueOf(doctor, field) !== null)
    .sort((a, b) => {
      const gap = valueOf(a, field)! - valueOf(b, field)!;
      return (direction === "asc" ? gap : -gap) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0);
    });

class DoctorFilterFlow {
  /** Điều kiện lọc trong câu hỏi về bác sĩ; null khi câu không hỏi bác sĩ hoặc không nêu điều kiện. */
  read(heard: Understanding, message: string): DoctorCriteria | null {
    if (!heard.subjects.includes("DOCTOR") || heard.aboutMe || heard.refused.length) return null;
    return readDoctorCriteria(message);
  }

  /** Trả lời ngay khi hiểu hết câu; còn chữ lạ thì null để AI đọc tên khoa hoặc tên bác sĩ. */
  async answer(criteria: DoctorCriteria, draft: ChatBookingDraft): Promise<AIChatbotOutput | null> {
    const rest = understand(criteria.rest.replace(FIND_VERB, ""));
    if (rest.general || rest.acts.length || rest.guessed || rest.subjects.some((key) => key !== "DOCTOR" && key !== "DEPARTMENT" && key !== "PRICE")) return null;
    const words = rest.unknown.filter((word) => !GLUE.has(word));
    const departments = await ChatbotContextService.getDepartments();
    if (words.length) {
      const department = findByName(words.join(" "), departments, (item) => item.name);
      return department ? this.build(criteria, department, draft, false) : null;
    }
    if (!rest.reference) return this.build(criteria, null, draft, false);
    const id = draft.departmentId ?? (draft.focus?.type === "department" ? draft.focus.id : draft.focus?.departmentId);
    const current = departments.find((item) => item.id === id);
    return current ? this.build(criteria, current, draft, false) : null;
  }

  /** Sau khi AI đọc câu: lọc theo khoa AI nhận ra; phần còn lại chưa hiểu thì nói rõ là chưa lọc. */
  async fallback(criteria: DoctorCriteria, departmentName: string | null | undefined, draft: ChatBookingDraft): Promise<AIChatbotOutput> {
    const department = findByName(departmentName, await ChatbotContextService.getDepartments(), (item) => item.name) ?? null;
    return this.build(criteria, department, draft, !department);
  }

  private async build(criteria: DoctorCriteria, scope: Scope, draft: ChatBookingDraft, partial: boolean): Promise<AIChatbotOutput> {
    const context = await ChatbotContextService.load("DOCTOR_LIST", { departmentId: scope?.id });
    const all = context.doctors.filter((doctor) => !scope || doctor.departmentId === scope.id);
    const sort = sortOf(criteria);
    const found = sorted(all.filter((doctor) => criteria.conditions.every((condition) => matches(doctor, condition))), sort);
    // Không ai đạt thì đưa danh sách gần nhất với yêu cầu và nói rõ, không để người dùng gặp ngõ cụt.
    const list = found.length ? found : sorted(all, sort);
    const place = scope?.name ?? "Cơ sở khám";
    const wanted = criteria.conditions.map(describe).join(", ");
    const order = `xếp theo ${SORT_LABEL[sort.field][sort.direction]}`;
    const shown = Math.min(list.length, SHOWN);
    const few = list.length > shown ? `Dưới đây là ${shown} bác sĩ đầu tiên, ${order}.` : `Danh sách ${order}.`;
    const reply = !list.length
      ? `${place} chưa có dữ liệu để lọc bác sĩ theo yêu cầu này.`
      : !wanted
        ? `Đây là các bác sĩ của ${scope ? place : "cơ sở khám"}, ${order}.`
        : found.length
          ? `${place} có ${found.length} bác sĩ ${wanted}. ${few}`
          : `${place} hiện không có bác sĩ ${wanted}. Đây là các bác sĩ khác, ${order}.`;
    const results = buildDoctorResults({ ...context, doctors: list }, undefined, SHOWN).map((group) => ({
      ...group,
      // Màn danh sách bác sĩ chưa lọc theo các điều kiện này nên nhãn nút không được ghi số đã lọc.
      viewAll: scope ? { label: `Xem mọi bác sĩ ${scope.name}`, departmentId: scope.id } : { label: "Xem mọi bác sĩ" },
    }));
    return {
      reply: partial ? `Kun lọc theo điều kiện dưới đây, chưa lọc theo chi tiết khác trong câu hỏi. ${reply}` : reply,
      intent: "DOCTOR_LIST",
      state: "CHOOSING_DOCTOR",
      nextStep: "CHOOSE_DOCTOR",
      confidence: 1,
      draft: scope ? { ...draft, focus: { type: "department", id: scope.id, name: scope.name, departmentId: scope.id } } : draft,
      results: results.length ? results : undefined,
      suggestedActions: [{ type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} }],
    };
  }
}

export default new DoctorFilterFlow();
