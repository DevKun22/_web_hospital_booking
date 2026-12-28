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
/** `at`: lúc việc xảy ra, để tìm mục gần nhất; lịch đã hủy tính theo lúc hủy chứ không theo ngày khám. */
type Row = { id: string; kind: RecordKind; title: string; subtitle: string; day: string; at: number; status?: string; relative?: boolean; amount?: number };

const money = (value: number) => `${value.toLocaleString("vi-VN")} đ`;
const dayOf = (value: Date | string | null | undefined) => (value ? getVietnamNowParts(new Date(value)).date : "");
const label = (day: string) => (day ? formatDateLabel(day) : "chưa rõ ngày");
const doctorOf = (doctor: { title: string | null; user: { fullName: string | null } | null } | null | undefined) =>
  doctor?.user?.fullName ? `${doctor.title || ""} ${doctor.user.fullName}`.trim() : "Bác sĩ";
type Visit = { appointmentDate: Date; startTime: string; dependentProfileId: string | null } | null | undefined;
/** Khám cùng ngày với tiêu đề thẻ thì chỉ ghi giờ. */
const visitOf = (visit: Visit, titleDay: string) => {
  if (!visit) return "";
  const day = visit.appointmentDate.toISOString().slice(0, 10);
  return `khám ${visit.startTime}${day === titleDay ? "" : ` ngày ${label(day)}`}`;
};
const timeOf = (value: Date | string | null | undefined) => (value ? new Date(value).getTime() : 0);

/** Một hóa đơn có thể vừa đã thanh toán vừa có khoản chờ hoàn hay trả thêm: mỗi khoản một dòng, khoản cần chú ý đứng trước. */
const invoiceRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listInvoices(patientId, { page: 1, limit: FETCH_LIMIT });
  return items.flatMap((item) => {
    const day = dayOf(item.createdAt);
    const code = `${item.invoiceCode} · ${label(day)}`;
    const refund = item.refundPending ?? 0;
    const extra = item.supplementDue;
    const row = (status: string, amount: number, title: string, note: string): Row => ({
      id: item.id, kind: "invoice", day, at: timeOf(item.createdAt), relative: Boolean(item.appointment?.dependentProfileId), status, amount, title, subtitle: [note, code].filter(Boolean).join(" · "),
    });
    const whole = `hóa đơn ${money(item.finalAmount)}`;
    const waiting = [extra > 0 ? `còn trả thêm ${money(extra)}` : "", refund > 0 ? `đang chờ hoàn ${money(refund)}` : "", item.refundInProgress ? "đang hoàn qua VNPay" : "", ...item.surplusPayments.filter((row) => row.state !== "REFUNDED").map((row) => `chờ hoàn ${money(row.amount)} trả thừa`)].filter(Boolean).join(", ");
    return [
      ...(item.status === "UNPAID" ? [row("UNPAID", item.finalAmount, `Cần trả ${money(item.finalAmount)}`, "")] : []),
      ...(extra > 0 ? [row("UNPAID", extra, `Cần trả thêm ${money(extra)}`, `Tiền thuốc bổ sung, trả tại quầy, ${whole}`)] : []),
      ...(refund > 0 ? [row("REFUND_PENDING", refund, `Được hoàn ${money(refund)}`, `Nhận tại quầy thu ngân, ${whole}`)] : []),
      ...(item.status === "UNPAID" ? [] : [row(item.status, item.finalAmount, money(item.finalAmount), waiting)]),
    ];
  });
};

const prescriptionRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listPrescriptions(patientId, { page: 1, limit: FETCH_LIMIT });
  return items.map((item) => ({
    id: item.id,
    kind: "prescription",
    day: dayOf(item.issuedAt),
    at: timeOf(item.issuedAt),
    relative: Boolean(item.appointment?.dependentProfileId),
    status: item.state,
    title: `Đơn thuốc ngày ${label(dayOf(item.issuedAt))}`,
    subtitle: [item.prescriptionCode, doctorOf(item.doctor), visitOf(item.appointment, dayOf(item.issuedAt))].filter(Boolean).join(" · "),
  }));
};

const recordRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await PatientPortalService.listMedicalRecords(patientId, { page: 1, limit: FETCH_LIMIT });
  return items.map((item) => ({
    id: item.id,
    kind: "medical_record",
    day: dayOf(item.publishedAt),
    at: timeOf(item.publishedAt),
    relative: Boolean(item.appointment?.dependentProfileId),
    title: `Kết quả khám ngày ${label(dayOf(item.publishedAt))}`,
    subtitle: [doctorOf(item.doctor), visitOf(item.appointment, dayOf(item.publishedAt))].filter(Boolean).join(" · "),
  }));
};

const notificationRows = async (patientId: string): Promise<Row[]> => {
  const { items } = await NotificationService.listForPatient({ userId: patientId, page: 1, limit: 20, unreadOnly: true });
  return items.map((item) => ({ id: item.id, kind: "notification", day: "", at: timeOf(item.createdAt), status: "UNREAD", title: item.title, subtitle: "Chưa đọc" }));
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
      at: status === "CANCELLED" && item.cancelledAt ? timeOf(item.cancelledAt) : Date.parse(`${day}T${item.startTime}:00+07:00`),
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

const statusDef = (row: Row) => (row.status ? subjectOf(SUBJECT_OF_KIND[row.kind]).statuses?.[row.status] : undefined);

/** Lịch trong ngày ghi "Hôm nay" để không bị bỏ sót. */
const labelOf = (row: Row) =>
  row.kind === "appointment" && row.status === "UPCOMING" && row.day === getVietnamNowParts().date ? "Hôm nay" : statusDef(row)?.label;

/** `named`: tiêu đề nhóm đã là tên trạng thái nên thẻ không lặp lại, trừ khi nhãn nói thêm điều khác ("Hôm nay"). */
const group = (title: string, rows: Row[], named = false): ChatbotResultGroup => {
  const kind = SUBJECT_OF_KIND[rows[0].kind];
  const def = subjectOf(kind);
  const name = def.title.toLowerCase();
  const statuses = new Set(rows.map((row) => row.status));
  const tabs = new Set(rows.map((row) => statusDef(row)?.tab ?? def.screen?.tab));
  const only = statuses.size === 1 ? statusDef(rows[0])?.label.toLowerCase() : "";
  return {
    type: "records",
    title: `${title} (${rows.length})`,
    items: rows.slice(0, MAX_CARDS).map((row) => {
      const text = labelOf(row);
      const tone = statusDef(row)?.tone;
      return { type: "record" as const, id: row.id, kind: row.kind, title: row.title, subtitle: row.subtitle, ...(text && !(named && text === statusDef(row)?.label) ? { statusLabel: text } : {}), ...(tone ? { tone } : {}) };
    }),
    total: rows.length,
    limit: MAX_CARDS,
    // Nhóm nằm trọn trong một phần của màn danh sách thì mở đúng phần đó.
    viewAll: { label: tabs.size === 1 && only ? `Xem ${rows.length} ${name} ${only}` : `Xem tất cả ${name}`, ...(tabs.size === 1 && [...tabs][0] ? { tab: [...tabs][0] } : {}) },
  };
};

/** `guessed`: bộ lọc suy ra từ chữ nghe gần giống hoặc do AI đoán, phải nói rõ Kun hiểu câu thế nào. */
type Filter = { statuses: string[]; period: AccountPeriod | null; relative: boolean; latest: boolean; guessed: boolean };
/** `present`: các trạng thái tài khoản đang có, để chỉ gợi ý bộ lọc có kết quả. */
type Section = { line: string; groups: ChatbotResultGroup[]; present: string[] };

/** Mỗi hóa đơn, đơn thuốc, lịch hẹn chỉ một thẻ: giữ dòng đứng trước, là dòng cần chú ý hơn. */
export const onePerRecord = <T extends { id: string }>(rows: T[]) => rows.filter((row, index) => rows.findIndex((other) => other.id === row.id) === index);

/** Hỏi đúng một trạng thái thì một nhóm mang tên trạng thái đó; hỏi rộng thì việc còn chờ đứng trước, phần còn lại sau. */
const groupsOf = (topic: AccountTopic, rows: Row[], wanted: number) => {
  const { title, restTitle, statuses } = subjectOf(topic);
  if (!statuses) return [group(title, rows)];
  const label = statusDef(rows[0])?.label;
  if (wanted && label && rows.every((row) => row.status === rows[0].status)) return [group(label, rows, true)];
  const waiting = rows.filter((row) => statusDef(row)?.attention);
  const rest = rows.filter((row) => !statusDef(row)?.attention);
  return [...(waiting.length ? [group("Cần chú ý", waiting)] : []), ...(rest.length ? [group(restTitle ?? "Đã xong", rest)] : [])];
};

const sumOf = (rows: Row[], status: string) => rows.filter((row) => row.status === status).reduce((total, row) => total + (row.amount ?? 0), 0);

/** Hỏi chung về hóa đơn: nói thẳng còn phải trả gì và được nhận lại gì. */
const invoiceLine = (rows: Row[]) => {
  const due = sumOf(rows, "UNPAID");
  const refund = sumOf(rows, "REFUND_PENDING");
  const pay = due ? `Quý khách còn phải trả ${money(due)}` : "Quý khách không còn khoản nào phải trả";
  return `${pay}${refund ? ` và đang được hoàn ${money(refund)}, nhận tại quầy thu ngân` : ""}.`;
};

const section = (topic: Exclude<AccountTopic, "TODO">, all: Row[], filter: Filter): Section => {
  const def = subjectOf(topic);
  const title = def.title.toLowerCase();
  const present = [...new Set(all.map((row) => row.status ?? ""))];
  const wanted = statusesOf(topic).filter(([key]) => filter.statuses.includes(key));
  const scope = [filter.relative ? "của người thân" : "", filter.period?.label ?? ""].filter(Boolean).join(" ");
  const matching = all
    .filter((row) => !filter.relative || row.relative)
    .filter((row) => !filter.period || (row.day >= filter.period.from && row.day <= filter.period.to))
    .filter((row) => !wanted.length || wanted.some(([key]) => key === row.status));
  const rows = onePerRecord(matching);
  // Hỏi rộng ("lịch đã qua") thì chỉ nêu tên những nhóm thật sự có.
  const named = rows.length ? wanted.filter(([key]) => rows.some((row) => row.status === key)) : wanted;
  const name = `${title}${named.length ? ` ${named.map(([, item]) => item.label.toLowerCase()).join(", ")}` : ""}${scope ? ` ${scope}` : ""}`;
  if (!rows.length) {
    // Lọc không ra nhưng tài khoản có dữ liệu: luôn cho thấy những gì đang có, để câu nghe nhầm không che mất khoản thật.
    const own = onePerRecord(all);
    if (own.length && (wanted.length || scope)) return { line: `Quý khách không có ${name}. Hiện tài khoản có ${own.length} ${title}:`, groups: groupsOf(topic, own, 0), present };
    return { line: `Quý khách chưa có ${name}.`, groups: [], present };
  }
  if (filter.latest) {
    // Lịch sắp tới: gần nhất là lịch đến sớm nhất. Còn lại: lần xảy ra sau cùng.
    const upcoming = rows.filter((row) => row.status === "UPCOMING").sort((a, b) => a.at - b.at)[0];
    const row = upcoming ?? [...rows].sort((a, b) => b.at - a.at)[0];
    const more = rows.length > 1 ? ` Quý khách có tất cả ${rows.length} ${name}.` : "";
    const found = groupsOf(topic, rows, wanted.length).map((item) => item.viewAll).filter((item) => item !== undefined);
    const single = group("Gần nhất", [row]);
    return { line: `Đây là ${name} gần nhất.${more}`, groups: [{ ...single, title: "Gần nhất", total: rows.length, viewAll: found.length === 1 ? found[0] : { label: `Xem tất cả ${title}` } }], present };
  }
  const sum = topic === "INVOICE" && wanted.length === 1 ? `, tổng ${money(rows.reduce((total, row) => total + (row.amount ?? 0), 0))}` : "";
  const groups = groupsOf(topic, rows, wanted.length);
  if (topic === "INVOICE" && !wanted.length && !scope && !filter.guessed) return { line: invoiceLine(matching), groups, present };
  const waiting = wanted.length ? [] : rows.filter((row) => statusDef(row)?.attention);
  const kinds = [...new Set(waiting.map((row) => statusDef(row)?.label.toLowerCase()))];
  const part = waiting.length && waiting.length < rows.length ? `, trong đó ${waiting.length} ${kinds.join(", ")}` : "";
  const lead = filter.guessed ? `Kun hiểu là Quý khách hỏi ${name}: hiện có ${rows.length}` : `Quý khách có ${rows.length} ${name}`;
  return { line: `${lead}${part}${sum}.`, groups, present };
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
    ["Đơn thuốc cần nhận", prescriptions.filter((row) => row.status === "WAITING" || row.status === "CONTACT")],
  ]
    .filter(([, rows]) => (rows as Row[]).length)
    // Màn mở của Kun chỉ hiện thẻ, không có tiêu đề nhóm, nên thẻ giữ nhãn trạng thái.
    .map(([title, rows]) => group(title as string, rows as Row[]));
  const news = unread ? ` Ngoài ra có ${unread} thông báo chưa đọc.` : "";
  return { line: groups.length ? `Đây là việc đang chờ Quý khách.${news}` : `Quý khách không có việc nào đang chờ.${news}`, groups, present: [] };
};

const chip = (name: string, question: string): SuggestedAction => ({ type: "ASK_QUESTION", label: name, payload: { question } });

/** Gợi ý theo mục vừa xem: các trạng thái khác mà tài khoản đang có, và nút mở đúng phần vừa xem. */
const chipsFor = (topic: AccountTopic, chosen: string[], present: string[]): SuggestedAction[] => {
  if (topic === "TODO") return [chip("Hóa đơn", "Hóa đơn"), chip("Đơn thuốc", "Đơn thuốc"), chip("Lịch hẹn", "Lịch hẹn")];
  const { title } = subjectOf(topic);
  const tabs = new Set(statusesOf(topic).filter(([key]) => chosen.includes(key)).map(([, item]) => item.tab));
  const open = screenAction(topic, true, tabs.size === 1 ? [...tabs][0] : undefined);
  return [
    ...statusesOf(topic).filter(([key]) => !chosen.includes(key) && present.includes(key)).slice(0, 2).map(([, item]) => chip(item.label, `${title} ${item.label.toLowerCase()}`)),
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
      latest: heard.latest,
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
      suggestedActions: chipsFor(topics[0], filter.statuses, sections[0].present),
    };
    return { personal: true, output };
  }
}

export default new AccountFlow();
