import { getRuntimeConfig } from "../../config/runtimeConfig.js";

// Thư về lịch hẹn: xác nhận, hủy, đổi, nhắc trước giờ khám. Chỉ nêu thông tin hẹn (mã, người khám, bác sĩ, giờ, nơi khám),
// không bao giờ ghi lý do khám, chẩn đoán hay nội dung y tế.
export type AppointmentEmailKind = "CONFIRMED" | "CANCELLED" | "RESCHEDULED" | "REMINDER";

export type AppointmentEmailData = {
  appointmentId: string;
  bookingCode: string;
  patientName: string;
  doctorName: string;
  departmentName: string;
  appointmentDate: Date;
  startTime: string;
  endTime: string;
  facility?: { name: string; address: string } | null;
  cancelReason?: string | null;
  previous?: { bookingCode: string; appointmentDate: Date; startTime: string } | null;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

// Ngày hẹn là ngày lịch (lưu 00:00 UTC) nên đọc theo UTC để không lệch ngày.
const formatDay = (date: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

const HEADINGS: Record<AppointmentEmailKind, { subject: string; lead: string }> = {
  CONFIRMED: { subject: "Lịch khám đã được xác nhận", lead: "Lịch khám của bạn đã được xác nhận." },
  CANCELLED: { subject: "Lịch khám đã hủy", lead: "Lịch khám dưới đây đã được hủy." },
  RESCHEDULED: { subject: "Lịch khám đã được đổi", lead: "Lịch khám của bạn đã được đổi sang thời gian mới." },
  REMINDER: { subject: "Nhắc lịch khám", lead: "Bạn sắp đến giờ khám." },
};

const calendarStamp = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
// Giờ khám là giờ Việt Nam.
const instant = (date: Date, time: string) => new Date(`${date.toISOString().slice(0, 10)}T${time.slice(0, 5)}:00+07:00`);
const calendarText = (value: string) => value.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

export const buildAppointmentCalendar = (data: AppointmentEmailData, now = new Date()) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DevKunCare//Dat lich//VI",
    "BEGIN:VEVENT",
    `UID:${data.bookingCode}@devkuncare`,
    `DTSTAMP:${calendarStamp(now)}`,
    `DTSTART:${calendarStamp(instant(data.appointmentDate, data.startTime))}`,
    `DTEND:${calendarStamp(instant(data.appointmentDate, data.endTime || data.startTime))}`,
    `SUMMARY:${calendarText(`Lịch khám với ${data.doctorName}`)}`,
    ...(data.facility ? [`LOCATION:${calendarText(`${data.facility.name}, ${data.facility.address}`)}`] : []),
    `DESCRIPTION:${calendarText(`Mã lịch ${data.bookingCode}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");

export const buildAppointmentEmailTemplate = (kind: AppointmentEmailKind, data: AppointmentEmailData) => {
  const { email, web } = getRuntimeConfig();
  const brandName = email.brandName;
  const heading = HEADINGS[kind];
  const link = `${web.baseUrl.replace(/\/+$/, "")}/tai-khoan/lich-hen/${data.appointmentId}`;
  const rows: [string, string][] = [
    ["Mã lịch", data.bookingCode],
    ["Người khám", data.patientName],
    ["Bác sĩ", data.doctorName],
    ["Chuyên khoa", data.departmentName],
    ["Thời gian", `${data.startTime} - ${data.endTime}, ${formatDay(data.appointmentDate)}`],
  ];
  if (data.facility) rows.push(["Nơi khám", `${data.facility.name}, ${data.facility.address}`]);
  if (kind === "RESCHEDULED" && data.previous) {
    rows.push(["Lịch cũ", `${data.previous.startTime}, ${formatDay(data.previous.appointmentDate)} (mã ${data.previous.bookingCode})`]);
  }
  if (kind === "CANCELLED" && data.cancelReason?.trim()) rows.push(["Lý do hủy", data.cancelReason.trim()]);

  const advice =
    kind === "CANCELLED"
      ? "Bạn có thể đặt lịch mới trên website hoặc liên hệ cơ sở khám."
      : "Cần đổi giờ khám, bạn liên hệ cơ sở khám. Nên đến trước giờ hẹn để làm thủ tục.";

  return {
    subject: `[${brandName}] ${heading.subject} (${data.bookingCode})`,
    text: [
      brandName,
      "",
      heading.lead,
      "",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      "",
      advice,
      `Xem lịch hẹn: ${link}`,
    ].join("\n"),
    html: `<!doctype html>
<html lang="vi">
  <body style="margin:0;background:#f6f8fb;color:#102033;font-family:Arial,sans-serif">
    <div style="max-width:560px;margin:0 auto;padding:24px">
      <div style="background:#fff;border:1px solid #e6eaf0;border-radius:12px;padding:24px">
        <h1 style="margin:0 0 8px;font-size:20px">${escapeHtml(heading.subject)}</h1>
        <p style="margin:0 0 16px">${escapeHtml(heading.lead)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          ${rows.map(([label, value]) => `<tr><td style="padding:6px 12px 6px 0;color:#5b6b7d;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:6px 0;font-weight:600">${escapeHtml(value)}</td></tr>`).join("")}
        </table>
        <p style="margin:16px 0;font-size:14px">${escapeHtml(advice)}</p>
        <a href="${escapeHtml(link)}" style="display:inline-block;background:#0369a1;color:#fff;text-decoration:none;border-radius:8px;padding:10px 16px;font-size:14px">Xem lịch hẹn</a>
        <p style="margin:16px 0 0;font-size:12px;color:#5b6b7d">${escapeHtml(brandName)}</p>
      </div>
    </div>
  </body>
</html>`,
    calendar: kind === "CONFIRMED" || kind === "RESCHEDULED" ? buildAppointmentCalendar(data) : null,
  };
};
