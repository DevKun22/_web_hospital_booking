import PatientPortalService from "../../patientPortal.service.js";
import NotificationService from "../../notification.service.js";
import { getVietnamNowParts } from "../../../utils/time.js";
import { formatDateLabel } from "../flows/booking.builders.js";
import type { AIChatbotOutput, ChatbotActor, ChatBookingDraft, SuggestedAction } from "../chatbot.types.js";
import { ACCOUNT_TOPICS, type AccountTopic } from "./account.topics.js";

// Tra cứu dữ liệu tài khoản trong khung chat. Danh tính CHỈ lấy từ token (actor), mọi đọc đi qua PatientPortalService như cổng
// người khám. Chỉ đọc, không gọi AI, không gửi dữ liệu cho AI. Câu trả lời chỉ có mã, ngày, số tiền, trạng thái: không có
// chẩn đoán, chỉ số xét nghiệm hay tên thuốc.

const MAX_LINES = 3;
const MAX_TOPICS = 3;
const UPCOMING_STATUSES = new Set(["PENDING", "CONFIRMED", "CHECKED_IN"]);

const money = (value: number) => `${value.toLocaleString("vi-VN")} đ`;
const day = (value: Date | null | undefined) => (value ? formatDateLabel(getVietnamNowParts(value).date) : "chưa rõ ngày");
const doctorOf = (doctor: { title: string | null; user: { fullName: string | null } | null } | null) =>
  doctor?.user?.fullName ? `${doctor.title || ""} ${doctor.user.fullName}`.trim() : "bác sĩ";

const invoiceSummary = async (patientId: string) => {
  const { items } = await PatientPortalService.listInvoices(patientId, { page: 1, limit: 100 });
  const due = items
    .map((item) => ({ code: item.invoiceCode, amount: item.status === "UNPAID" ? item.finalAmount : item.supplementDue, atCounter: item.status !== "UNPAID" }))
    .filter((item) => item.amount > 0);
  const refunds = items.filter((item) => (item.refundPending ?? 0) > 0);
  if (!due.length && !refunds.length) return "Hóa đơn: Quý khách không còn khoản nào chờ trả hay chờ hoàn.";
  const lines: string[] = [];
  if (due.length) {
    lines.push(`Còn phải trả ${money(due.reduce((sum, item) => sum + item.amount, 0))}:`);
    lines.push(...due.slice(0, MAX_LINES).map((item) => `• ${item.code}: ${money(item.amount)}${item.atCounter ? " (trả tại quầy)" : ""}`));
    if (due.length > MAX_LINES) lines.push(`• và ${due.length - MAX_LINES} hóa đơn khác`);
  }
  if (refunds.length) {
    lines.push(`Đang chờ hoàn cho Quý khách ${money(refunds.reduce((sum, item) => sum + (item.refundPending ?? 0), 0))}, nhận tại quầy thu ngân:`);
    lines.push(...refunds.slice(0, MAX_LINES).map((item) => `• ${item.invoiceCode}: ${money(item.refundPending ?? 0)}`));
  }
  return lines.join("\n");
};

const prescriptionSummary = async (patientId: string) => {
  const { items, meta } = await PatientPortalService.listPrescriptions(patientId, { page: 1, limit: MAX_LINES });
  if (!items.length) return "Đơn thuốc: tài khoản của Quý khách chưa có đơn thuốc nào.";
  return [
    `Quý khách có ${meta.total} đơn thuốc, gần nhất:`,
    ...items.map((item) => `• ${day(item.issuedAt)}, ${doctorOf(item.doctor)}: ${item.dispenseStatus === "DISPENSED" ? "đã cấp" : "chưa cấp"}`),
    'Tên thuốc và cách dùng xem trong mục "Đơn thuốc".',
  ].join("\n");
};

const recordSummary = async (patientId: string) => {
  const { items, meta } = await PatientPortalService.listMedicalRecords(patientId, { page: 1, limit: MAX_LINES });
  if (!items.length) return "Kết quả khám: chưa có phiếu khám nào được công bố trong tài khoản.";
  return [
    `Quý khách có ${meta.total} phiếu khám, gần nhất:`,
    ...items.map((item) => `• ${day(item.publishedAt)}, ${doctorOf(item.doctor)}`),
    'Kun không đọc nội dung kết quả, Quý khách mở mục "Kết quả khám" để xem.',
  ].join("\n");
};

const notificationSummary = async (patientId: string) => {
  const count = await NotificationService.unreadCount(patientId);
  return count ? `Thông báo: Quý khách có ${count} thông báo chưa đọc.` : "Thông báo: Quý khách đã đọc hết thông báo.";
};

const todoSummary = async (patientId: string) => {
  const today = getVietnamNowParts().date;
  const [appointments, invoices, unread] = await Promise.all([
    PatientPortalService.listAppointments(patientId, { page: 1, limit: 20 }),
    invoiceSummary(patientId),
    notificationSummary(patientId),
  ]);
  const upcoming = appointments.items
    .filter((item) => UPCOMING_STATUSES.has(item.status) && item.appointmentDate.toISOString().slice(0, 10) >= today)
    .sort((a, b) => `${a.appointmentDate.toISOString()} ${a.startTime}`.localeCompare(`${b.appointmentDate.toISOString()} ${b.startTime}`));
  const next = upcoming[0];
  const schedule = next
    ? `Lịch khám gần nhất: ${next.startTime} ngày ${formatDateLabel(next.appointmentDate.toISOString().slice(0, 10))}.`
    : "Quý khách chưa có lịch khám nào sắp tới.";
  return [schedule, invoices, unread].join("\n");
};

const readers: Record<AccountTopic, (patientId: string) => Promise<string>> = {
  INVOICE: invoiceSummary,
  PRESCRIPTION: prescriptionSummary,
  MEDICAL_RECORD: recordSummary,
  NOTIFICATION: notificationSummary,
  TODO: todoSummary,
};

const output = (input: { reply: string; draft: ChatBookingDraft; suggestedActions?: SuggestedAction[]; login?: boolean }): AIChatbotOutput => ({
  reply: input.reply,
  intent: "GENERAL_HOSPITAL_INFO",
  state: input.login ? "LOGIN_REQUIRED" : "BOOKING_GUIDE",
  nextStep: input.login ? "LOGIN" : "END",
  confidence: 0.9,
  draft: input.draft,
  suggestedActions: input.suggestedActions ?? [],
});

class AccountFlow {
  async handle(input: { actor: ChatbotActor; topics: AccountTopic[]; draft: ChatBookingDraft }) {
    // Không rõ muốn xem gì thì trả tổng quan thay vì hỏi lại hay đoán một nguồn.
    const topics: AccountTopic[] = input.topics.length && !input.topics.includes("TODO") ? [...new Set(input.topics)].slice(0, MAX_TOPICS) : ["TODO"];
    if (!input.actor) {
      const names = topics.map((key) => ACCOUNT_TOPICS[key].title.toLowerCase()).join(", ");
      return {
        personal: false,
        output: output({
          reply: `Để xem ${names}, Quý khách cần đăng nhập tài khoản người khám bằng email đã đặt lịch. Đăng nhập xong, Quý khách quay lại hỏi Kun là được.`,
          draft: input.draft,
          login: true,
          suggestedActions: [{ type: "LOGIN_REQUIRED", label: "Đăng nhập", payload: { next: "/tai-khoan" } }],
        }),
      };
    }
    const patientId = input.actor.userId;
    const parts = await Promise.all(topics.map((key) => readers[key](patientId)));
    return { personal: true, output: output({ reply: parts.join("\n\n"), draft: input.draft }) };
  }
}

export default new AccountFlow();
