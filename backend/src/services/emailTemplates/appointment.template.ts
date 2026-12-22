import { getRuntimeConfig } from "../../config/runtimeConfig.js";
import { escapeEmailHtml, renderEmailLayout } from "./emailLayout.js";

// Thư về lịch hẹn: xác nhận, hủy, đổi, nhắc trước giờ khám. Chỉ nêu thông tin hẹn (mã, người được khám, bác sĩ, giờ, nơi khám),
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

// Ngày hẹn là ngày lịch (lưu 00:00 UTC) nên đọc theo UTC để không lệch ngày.
const formatDay = (date: Date) =>
  new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const HEADINGS: Record<AppointmentEmailKind, { subject: string; title: string; lead: string; badge: string }> = {
  CONFIRMED: { subject: "Đã xác nhận lịch khám", title: "Lịch khám đã được xác nhận", lead: "Lịch khám của bạn đã được xác nhận.", badge: "background:#e3f6ec;color:#146c43" },
  CANCELLED: { subject: "Đã hủy lịch khám", title: "Lịch khám đã hủy", lead: "Lịch khám dưới đây đã được hủy.", badge: "background:#fdecea;color:#b42318" },
  RESCHEDULED: { subject: "Đã đổi lịch khám sang", title: "Lịch khám đã được đổi", lead: "Lịch khám của bạn đã chuyển sang thời gian mới.", badge: "background:#e8f1fb;color:#0b5394" },
  REMINDER: { subject: "Nhắc lịch khám", title: "Nhắc lịch khám", lead: "Bạn có một lịch khám sắp tới.", badge: "background:#fff4dc;color:#8a5300" },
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
  const baseUrl = web.baseUrl.replace(/\/+$/, "");
  const detailLink = `${baseUrl}/tai-khoan/lich-hen/${data.appointmentId}`;
  const action = kind === "CANCELLED"
    ? { label: "Tìm lịch khám mới", url: `${baseUrl}/dat-lich` }
    : { label: kind === "RESCHEDULED" ? "Xem lịch hẹn mới" : "Xem chi tiết lịch hẹn", url: detailLink };
  const rows: [string, string][] = [
    ["Mã lịch", data.bookingCode],
    ["Người được khám", data.patientName],
    ["Bác sĩ", data.doctorName],
    ["Chuyên khoa", data.departmentName],
    ["Thời gian", `${data.startTime} - ${data.endTime}, ${formatDay(data.appointmentDate)}`],
  ];
  if (data.facility) rows.push(["Nơi khám", `${data.facility.name}, ${data.facility.address}`]);
  if (kind === "RESCHEDULED" && data.previous) {
    rows.push(["Lịch cũ", `${data.previous.startTime}, ${formatDay(data.previous.appointmentDate)} (mã ${data.previous.bookingCode})`]);
  }
  if (kind === "CANCELLED" && data.cancelReason?.trim()) rows.push(["Lý do hủy", data.cancelReason.trim()]);

  const advice: Record<AppointmentEmailKind, string> = {
    CONFIRMED: "Bạn có thể kiểm tra điều kiện và số lượt đổi lịch còn lại trong chi tiết lịch hẹn. Vui lòng đến sớm để làm thủ tục.",
    CANCELLED: "Nếu vẫn có nhu cầu khám, bạn có thể chọn một giờ trống khác trên website.",
    RESCHEDULED: "Vui lòng kiểm tra lại thời gian mới và đến sớm để làm thủ tục.",
    REMINDER: "Vui lòng đến sớm để làm thủ tục.",
  };

  const time = `${data.startTime} - ${data.endTime}`;
  const day = capitalize(formatDay(data.appointmentDate));
  const shortDay = `${formatDay(data.appointmentDate).split(",")[0]} ${data.appointmentDate.toISOString().slice(8, 10)}/${data.appointmentDate.toISOString().slice(5, 7)}`;
  // Thời gian đã in lớn ở đầu thư nên bảng bên dưới không lặp lại.
  const details = rows.filter(([label]) => label !== "Thời gian");
  const hasCalendar = kind === "CONFIRMED" || kind === "RESCHEDULED";

  return {
    subject: `${heading.subject}: ${data.startTime}, ${shortDay}`,
    text: [
      brandName,
      "",
      heading.lead,
      "",
      ...rows.map(([label, value]) => `${label}: ${value}`),
      "",
      advice[kind],
      `${action.label}: ${action.url}`,
    ].join("\n"),
    html: renderEmailLayout({
      preheader: `${data.doctorName}, ${data.departmentName}. Mã lịch ${data.bookingCode}.`,
      title: heading.title,
      tone: "appointment",
      body: `<p style="margin:0 0 16px"><span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:13px;font-weight:700;${heading.badge}">${escapeEmailHtml(heading.lead)}</span></p>
      <p style="margin:0;font-size:26px;font-weight:700;line-height:1.3">${escapeEmailHtml(time)}</p>
      <p style="margin:0 0 16px;font-size:16px">${escapeEmailHtml(day)}</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.5">
        ${details.map(([label, value]) => `<tr><td style="width:36%;padding:8px 12px 8px 0;border-top:1px solid #e7edf2;color:#5b7083;vertical-align:top">${escapeEmailHtml(label)}</td><td style="padding:8px 0;border-top:1px solid #e7edf2;font-weight:600;vertical-align:top;overflow-wrap:anywhere">${escapeEmailHtml(value)}</td></tr>`).join("")}
      </table><p style="margin:16px 0 0;font-size:14px;line-height:1.6">${escapeEmailHtml(advice[kind])}${hasCalendar ? " Mở tệp đính kèm để thêm lịch này vào điện thoại." : ""}</p>`,
      action,
      links: data.facility && kind !== "CANCELLED"
        ? [{ label: "Chỉ đường", url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.facility.name}, ${data.facility.address}`)}` }]
        : undefined,
    }),
    calendar: hasCalendar ? buildAppointmentCalendar(data) : null,
  };
};
