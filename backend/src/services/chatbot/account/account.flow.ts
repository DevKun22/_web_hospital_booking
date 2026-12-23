import PatientPortalService from "../../patientPortal.service.js";
import NotificationService from "../../notification.service.js";
import { getVietnamNowParts } from "../../../utils/time.js";
import { formatDateLabel } from "../flows/booking.builders.js";
import type { AIChatbotOutput, ChatbotActor, ChatbotResultGroup, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import { subjectOf, type SubjectKey } from "../language/lexicon.js";
import { appointmentGroupOf } from "../../../utils/appointmentValidity.js";
import type { Understanding } from "../language/understand.js";
import { screenAction } from "../flows/system.replies.js";
import { periodRange, statusesOf, type AccountPeriod, type AccountTopic } from "./account.topics.js";

// Tra cứu dữ liệu tài khoản trong khung chat. Danh tính CHỈ lấy từ token (actor), mọi đọc đi qua PatientPortalService như cổng
// người khám. Chỉ đọc, không gọi AI, không gửi dữ liệu cho AI. Thẻ chỉ có mã, ngày giờ, số tiền, bác sĩ, trạng thái: không có
// chẩn đoán, chỉ số xét nghiệm hay tên thuốc.

const MAX_CARDS = 3;
const MAX_TOPICS = 3;
const FETCH_LIMIT = 100;

export type RecordKind = "appointment" | "invoice" | "prescription" | "medical_record" | "notification";
type Row = { id: string; kind: RecordKind; title: string; subtitle: string; day: string; status?: string; relative?: boolean; amount?: number };

const money = (value: number) => `${value.toLocaleString("vi-VN")} đ`;
const dayOf = (value: Date | string | null | undefined) => (value ? getVietnamNowParts(new Date(value)).date : "");
const label = (day: string) => (day ? formatDateLabel(day) : "chưa rõ ngày");
const doctorOf = (doctor: { title: string | null; user: { fullName: string | null } | null } | null | undefined) =>
  doctor?.user?.fullName ? `${doctor.title || ""} ${doctor.user.fullName}`.trim() : "Bác sĩ";
type Visit = { appointmentDate: Date; startTime: string; dependentProfileId: string | null } | null | undefined;
const visitOf = (visit: Visit) => (visit ? `khám ${visit.startTime} ngày ${label(visit.appointmentDate.toISOString().slice(0, 10))}` : "");

const invoiceRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listInvoices(patientId, { page: 1, limit: FETCH_LIMIT });
  return items.flatMap((item) => {
    const base = { id: item.id, kind: "invoice" as const, day: dayOf(item.createdAt), relative: Boolean(item.appointment?.dependentProfileId) };
    const row = (status: string, amount: number, note: string): Row => ({
      ...base,
      status,
      amount,
      title: money(amount),
      subtitle: `${item.invoiceCode} · ${label(base.day)}${note}`,
    });
    const rows: Row[] = [];
    const pending = item.refundPending ?? 0;
    if (item.status === "UNPAID") rows.push(row("UNPAID", item.finalAmount, ""));
    if (item.supplementDue > 0) rows.push(row("UNPAID", item.supplementDue, " · tiền thuốc bổ sung, trả tại quầy"));
    if (pending > 0) rows.push(row("REFUND_PENDING", pending, " · nhận tại quầy thu ngân"));
    if (item.status === "PAID") rows.push(row("PAID", item.finalAmount, ""));
    if (item.status === "REFUNDED") rows.push(row("REFUNDED", item.finalAmount, ""));
    if (item.status === "CANCELLED") rows.push(row("CANCELLED", item.finalAmount, ""));
    return rows;
  });
};

const prescriptionRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listPrescriptions(patientId, { page: 1, limit: FETCH_LIMIT });
  return items.map((item) => ({
    id: item.id,
    kind: "prescription",
    day: dayOf(item.issuedAt),
    relative: Boolean(item.appointment?.dependentProfileId),
    status: item.dispenseStatus === "DISPENSED" ? "DISPENSED" : "WAITING",
    title: `Đơn thuốc ngày ${label(dayOf(item.issuedAt))}`,
    subtitle: [item.prescriptionCode, doctorOf(item.doctor), visitOf(item.appointment)].filter(Boolean).join(" · "),
  }));
};

const recordRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listMedicalRecords(patientId, { page: 1, limit: FETCH_LIMIT });
  return items.map((item) => ({
    id: item.id,
    kind: "medical_record",
    day: dayOf(item.publishedAt),
    relative: Boolean(item.appointment?.dependentProfileId),
    title: `Kết quả khám ngày ${label(dayOf(item.publishedAt))}`,
    subtitle: [doctorOf(item.doctor), visitOf(item.appointment)].filter(Boolean).join(" · "),
  }));
};

const notificationRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await NotificationService.listForPatient({ userId: patientId, page: 1, limit: 20, unreadOnly: true });
  return items.map((item) => ({ id: item.id, kind: "notification", day: "", status: "UNREAD", title: item.title, subtitle: "Chưa đọc" }));
};

const appointmentRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listAppointments(patientId, { page: 1, limit: FETCH_LIMIT });
  const rows = items.map((item) => {
    const day = item.appointmentDate.toISOString().slice(0, 10);
    const status = appointmentGroupOf(item);
    return {
      id: item.id,
      kind: "appointment" as const,
      day,
      status,
      relative: Boolean(item.dependentProfileId),
      title: `${item.startTime} ngày ${label(day)}`,
      subtitle: [doctorOf(item.doctor), item.department?.name].filter(Boolean).join(" · "),
    };
  });
  // Lịch sắp tới xếp gần nhất trước; các nhóm khác giữ thứ tự mới nhất trước.
  const upcoming = rows.filter((row) => row.status === "UPCOMING").reverse();
  return [...upcoming, ...rows.filter((row) => row.status !== "UPCOMING")];
};

const readers: Record<Exclude<AccountTopic, "TODO">, (patientId: string) => Promise<Row[]>> = {
  APPOINTMENT: appointmentRows,
  INVOICE: invoiceRows,
  PRESCRIPTION: prescriptionRows,
  MEDICAL_RECORD: recordRows,
  NOTIFICATION: notificationRows,
};

const SUBJECT_OF_KIND: Record<RecordKind, SubjectKey> = {
  appointment: "APPOINTMENT",
  invoice: "INVOICE",
  prescription: "PRESCRIPTION",
  medical_record: "MEDICAL_RECORD",
  notification: "NOTIFICATION",
};

/** Nhãn và màu lấy từ từ điển; lịch trong ngày ghi "Hôm nay" để không bị bỏ sót. */
const statusOf = (row: Row) => {
  const status = row.status ? subjectOf(SUBJECT_OF_KIND[row.kind]).statuses?.[row.status] : undefined;
  if (!status) return {};
  const today = row.kind === "appointment" && row.status === "UPCOMING" && row.day === getVietnamNowParts().date;
  return { statusLabel: today ? "Hôm nay" : status.label, tone: status.tone };
};

const group = (title: string, rows: Row[]): ChatbotResultGroup => ({
  type: "records",
  title: `${title} (${rows.length})`,
  items: rows.slice(0, MAX_CARDS).map((row) => ({ type: "record" as const, id: row.id, kind: row.kind, title: row.title, subtitle: row.subtitle, ...statusOf(row) })),
  total: rows.length,
  limit: MAX_CARDS,
});

/** `guessed`: bộ lọc suy ra từ chữ nghe gần giống hoặc do AI đoán, phải nói rõ Kun hiểu câu thế nào. */
type Filter = { statuses: string[]; period: AccountPeriod | null; relative: boolean; guessed: boolean };
type Section = { line: string; groups: ChatbotResultGroup[] };

/** Chia theo trạng thái để khoản cần làm không lẫn với khoản đã xong; mục không có trạng thái thì một nhóm. */
const groupsOf = (topic: AccountTopic, rows: Row[]) => {
  const groups = statusesOf(topic)
    .map(([key, item]) => [item.label, rows.filter((row) => row.status === key)] as const)
    .filter(([, list]) => list.length)
    .map(([title, list]) => group(title, list));
  return groups.length ? groups : [group(subjectOf(topic).title, rows)];
};

/** Một hóa đơn có thể vừa đã thanh toán vừa có khoản chờ hoàn hay trả thêm: hiện ở hai nhóm nhưng chỉ đếm một lần. */
export const countOf = (rows: { id: string }[]) => new Set(rows.map((row) => row.id)).size;

const section = (topic: Exclude<AccountTopic, "TODO">, all: Row[], filter: Filter): Section => {
  const def = subjectOf(topic);
  const wanted = statusesOf(topic).filter(([key]) => filter.statuses.includes(key));
  const scope = [filter.relative ? "của người thân" : "", filter.period?.label ?? ""].filter(Boolean).join(" ");
  const rows = all
    .filter((row) => !filter.relative || row.relative)
    .filter((row) => !filter.period || (row.day >= filter.period.from && row.day <= filter.period.to))
    .filter((row) => !wanted.length || wanted.some(([key]) => key === row.status));
  // Hỏi rộng ("lịch đã qua") thì chỉ nêu tên những nhóm thật sự có.
  const named = rows.length ? wanted.filter(([key]) => rows.some((row) => row.status === key)) : wanted;
  const name = `${def.title.toLowerCase()}${named.length ? ` ${named.map(([, item]) => item.label.toLowerCase()).join(", ")}` : ""}${scope ? ` ${scope}` : ""}`;
  if (!rows.length) {
    // Lọc không ra nhưng tài khoản có dữ liệu: luôn cho thấy những gì đang có, để câu nghe nhầm không che mất khoản thật.
    if (all.length && (wanted.length || scope)) return { line: `Quý khách không có ${name}. Hiện tài khoản có ${countOf(all)} ${def.title.toLowerCase()}:`, groups: groupsOf(topic, all) };
    return { line: `Quý khách chưa có ${name}.`, groups: [] };
  }
  const sum = topic === "INVOICE" && wanted.length === 1 ? `, tổng ${money(rows.reduce((total, row) => total + (row.amount ?? 0), 0))}` : "";
  const total = countOf(rows);
  const repeated = total < rows.length ? " Hóa đơn có khoản chờ hoàn hoặc trả thêm được hiện ở cả hai nhóm." : "";
  const lead = filter.guessed ? `Kun hiểu là Quý khách hỏi ${name}: hiện có ${total}` : `Quý khách có ${total} ${name}`;
  return { line: `${lead}${sum}.${repeated}`, groups: groupsOf(topic, rows) };
};

const todo = async (patientId: string): Promise<Section> => {
  const [appointments, invoices, prescriptions, unread] = await Promise.all([
    appointmentRows(patientId),
    invoiceRows(patientId),
    prescriptionRows(patientId),
    NotificationService.unreadCount(patientId),
  ]);
  const upcoming = appointments.filter((row) => row.status === "UPCOMING");
  const groups = [
    ["Lịch sắp tới", upcoming],
    ["Chờ trả", invoices.filter((row) => row.status === "UNPAID")],
    ["Chờ hoàn", invoices.filter((row) => row.status === "REFUND_PENDING")],
    ["Đơn thuốc chờ cấp", prescriptions.filter((row) => row.status === "WAITING")],
  ]
    .filter(([, rows]) => (rows as Row[]).length)
    .map(([title, rows]) => group(title as string, rows as Row[]));
  const news = unread ? ` Ngoài ra có ${unread} thông báo chưa đọc.` : "";
  return { line: groups.length ? `Đây là việc đang chờ Quý khách.${news}` : `Quý khách không có việc nào đang chờ.${news}`, groups };
};

const chip = (name: string, question: string): SuggestedAction => ({ type: "ASK_QUESTION", label: name, payload: { question } });

/** Gợi ý theo mục vừa xem: các trạng thái khác của đúng mục đó. */
const chipsFor = (topic: AccountTopic, chosen: string[]): SuggestedAction[] => {
  if (topic === "TODO") return [chip("Hóa đơn", "Hóa đơn"), chip("Đơn thuốc", "Đơn thuốc"), chip("Lịch hẹn", "Lịch hẹn")];
  const { title } = subjectOf(topic);
  const open = screenAction(topic, true);
  return [
    ...statusesOf(topic).filter(([key]) => !chosen.includes(key)).slice(0, 2).map(([, item]) => chip(item.label, `${title} ${item.label.toLowerCase()}`)),
    ...(open ? [open] : []),
    chip("Việc cần làm", "Việc cần làm"),
  ];
};

class AccountFlow {
  async handle(input: { actor: ChatbotActor; topics: AccountTopic[]; statuses?: string[]; heard: Understanding; draft: ChatBookingDraft }) {
    // Không rõ muốn xem gì thì trả tổng quan thay vì hỏi lại hay đoán một nguồn.
    const topics: AccountTopic[] = input.topics.length && !input.topics.includes("TODO") ? [...new Set(input.topics)].slice(0, MAX_TOPICS) : ["TODO"];
    const base = { intent: "ACCOUNT_LOOKUP" as const, confidence: 0.9, draft: input.draft };
    if (!input.actor) {
      const names = topics.map((key) => subjectOf(key).title.toLowerCase()).join(", ");
      const output: AIChatbotOutput = {
        ...base,
        reply: `Để xem ${names}, Quý khách cần đăng nhập tài khoản người khám bằng email đã đặt lịch. Đăng nhập xong, Quý khách quay lại hỏi Kun là được.`,
        state: "LOGIN_REQUIRED",
        nextStep: "LOGIN",
        suggestedActions: [{ type: "LOGIN_REQUIRED", label: "Đăng nhập", payload: { next: subjectOf(topics[0]).screen?.web ?? "/tai-khoan" } }],
      };
      return { personal: false, output };
    }
    const patientId = input.actor.userId;
    const { heard } = input;
    // Trạng thái đọc được từ từ điển được ưu tiên; không có thì dùng của AI và nói rõ là Kun đang hiểu như vậy.
    const said = heard.statuses.filter((status) => topics.some((topic) => topic === status.subject)).map((status) => status.key);
    const guessedByAI = !said.length && Boolean(input.statuses?.length);
    const filter: Filter = {
      statuses: said.length ? said : (input.statuses ?? []),
      period: periodRange(heard.period, getVietnamNowParts().date),
      relative: heard.relative,
      guessed: heard.guessed || guessedByAI,
    };
    const sections = await Promise.all(
      topics.map(async (topic) => (topic === "TODO" ? todo(patientId) : section(topic, await readers[topic](patientId), filter))),
    );
    const note = heard.acts.includes("PAY") ? "Kun không thanh toán thay được, Quý khách mở hóa đơn để tự thanh toán nhé.\n" : "";
    const output: AIChatbotOutput = {
      ...base,
      reply: `${note}${sections.map((item) => item.line).join("\n\n")}`,
      state: "SHOWING_ACCOUNT",
      nextStep: "END",
      results: sections.flatMap((item) => item.groups),
      suggestedActions: chipsFor(topics[0], filter.statuses),
    };
    return { personal: true, output };
  }
}

export default new AccountFlow();
