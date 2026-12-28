import { prisma } from "../../../config/prisma.js";
import { packageCost } from "../../../utils/packageCost.js";
import type { AIChatbotOutput, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import ChatbotContextService from "../chatbot.context.js";
import type { SubjectKey } from "../language/lexicon.js";
import type { Mention } from "../language/name-reader.js";
import type { Understanding } from "../language/understand.js";
import { money } from "../rag/chunker.js";
import SiteFactsFlow from "./site-facts.flow.js";

// Câu có nhiều ý ("bác Thể mai còn giờ không, khám bao nhiêu tiền"): luồng chính trả lời ý chính, phần này trả lời nốt các ý còn lại.
// Số liệu đọc thẳng từ danh mục và thông tin cơ sở, không gọi thêm AI. Ý cần tra kho tri thức thì đưa nút hỏi riêng, không để rơi mất.

const FACTS: SubjectKey[] = ["PRICE", "HOURS", "ADDRESS"];
const ASK_APART: Partial<Record<SubjectKey, { topic: string; question: string }>> = {
  INSURANCE: { topic: "bảo hiểm y tế", question: "Có dùng bảo hiểm y tế được không" },
  PAYMENT: { topic: "cách thanh toán", question: "Thanh toán bằng cách nào" },
};
/** Các ý phụ được phép đi kèm câu hỏi giờ trống. */
export const SIDE_SUBJECTS: SubjectKey[] = [...FACTS, "INSURANCE", "PAYMENT"];

const doctorTitle = (doctor: { title: string | null; user: { fullName: string } }) => `${doctor.title ? `${doctor.title} ` : ""}${doctor.user.fullName}`;

class SideAnswersFlow {
  private async price(draft: ChatBookingDraft): Promise<string> {
    if (draft.packageId) {
      const pack = await prisma.package.findFirst({ where: { id: draft.packageId, isActive: true }, select: { name: true, basePrice: true, serviceFee: true, items: { select: { price: true, included: true } } } });
      if (pack) return `${pack.name} giá ${money(packageCost(pack).total)}, đã gồm khám bác sĩ.`;
    }
    if (draft.doctorId) {
      const doctor = await prisma.doctorProfile.findFirst({ where: { id: draft.doctorId }, select: { title: true, consultationFee: true, user: { select: { fullName: true } } } });
      if (doctor) return `Phí khám của ${doctorTitle(doctor)} là ${money(doctor.consultationFee)}.`;
    }
    const { doctors } = await ChatbotContextService.load("DOCTOR_LIST", { departmentId: draft.departmentId });
    const own = doctors.filter((doctor) => !draft.departmentId || doctor.departmentId === draft.departmentId);
    if (!own.length) return "";
    const fees = own.map((doctor) => doctor.consultationFee);
    const [low, high] = [Math.min(...fees), Math.max(...fees)];
    const place = own[0] && draft.departmentId ? (await ChatbotContextService.getDepartments()).find((item) => item.id === draft.departmentId)?.name : null;
    return `Phí khám${place ? ` tại ${place}` : ""} ${low === high ? `là ${money(low)}` : `từ ${money(low)} đến ${money(high)}, tùy bác sĩ`}.`;
  }

  /** Thêm câu trả lời cho các ý phụ vào sau câu trả lời chính. */
  async add(output: AIChatbotOutput, heard: Understanding): Promise<AIChatbotOutput> {
    const asked = heard.subjects.filter((key) => SIDE_SUBJECTS.includes(key));
    if (!asked.length) return output;
    const lines: string[] = [];
    if (asked.includes("PRICE")) lines.push(await this.price(output.draft));
    lines.push(...(await SiteFactsFlow.lines(asked)).parts);
    const apart = asked.flatMap((key) => ASK_APART[key] ?? []);
    if (apart.length) lines.push(`Về ${apart.map((item) => item.topic).join(" và ")}, Quý khách bấm nút bên dưới để Kun trả lời riêng nhé.`);
    const actions: SuggestedAction[] = apart.map((item) => ({ type: "ASK_QUESTION", label: `Hỏi về ${item.topic}`, payload: { question: item.question } }));
    const extra = lines.filter(Boolean);
    return extra.length ? { ...output, reply: `${output.reply}\n\n${extra.join("\n")}`, suggestedActions: [...actions, ...output.suggestedActions] } : output;
  }

  /** "So sánh giá khám bác sĩ Thể và bác sĩ Phượng": đọc phí từng người, không để kho tri thức chỉ tìm được một. */
  async comparePrices(names: Mention[], heard: Understanding, draft: ChatBookingDraft): Promise<AIChatbotOutput | null> {
    const doctors = names.filter((item) => item.kind === "doctor");
    if (!heard.subjects.includes("PRICE") || heard.available || doctors.length < 2 || doctors.some((item) => item.status !== "CLEAR")) return null;
    const ids = [...new Set(doctors.map((item) => item.items[0].id))];
    const rows = await prisma.doctorProfile.findMany({ where: { id: { in: ids } }, select: { id: true, departmentId: true, title: true, consultationFee: true, user: { select: { fullName: true } }, department: { select: { name: true } } } });
    if (rows.length < 2) return null;
    const sorted = rows.sort((a, b) => a.consultationFee - b.consultationFee);
    const same = sorted[0].consultationFee === sorted.at(-1)!.consultationFee;
    return {
      reply: `Phí khám của từng bác sĩ:\n${sorted.map((row) => `• ${doctorTitle(row)} (${row.department.name}): ${money(row.consultationFee)}`).join("\n")}${same ? "\nPhí khám bằng nhau." : ""}`,
      intent: "DOCTOR_LIST",
      state: "CHOOSING_DOCTOR",
      nextStep: "CHOOSE_DOCTOR",
      confidence: 1,
      draft,
      suggestedActions: sorted.slice(0, 3).map((row) => ({ type: "VIEW_DOCTOR", label: `Xem giờ của ${row.user.fullName}`, payload: { doctorId: row.id, departmentId: row.departmentId } })),
    };
  }
}

export default new SideAnswersFlow();
