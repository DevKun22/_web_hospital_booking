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

const HEADINGS: Record<AppointmentEmailKind, { subject: string; title: string; lead: string }> = {
  CONFIRMED: { subject: "Đã xác nhận lịch khám", title: "Lịch khám đã được xác nhận", lead: "Lịch khám của bạn đã được xác nhận." },
  CANCELLED: { subject: "Đã hủy lịch khám", title: "Lịch khám đã hủy", lead: "Lịch khám dưới đây đã được hủy." },
  RESCHEDULED: { subject: "Đã đổi lịch khám sang", title: "Lịch khám đã được đổi", lead: "Lịch khám của bạn đã chuyển sang thời gian mới." },
  REMINDER: { subject: "Nhắc lịch khám", title: "Nhắc lịch khám", lead: "Bạn có một lịch khám sắp tới." },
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
      body: `<p style="margin:0 0 8px;font-size:15px;font-weight:700">${escapeEmailHtml(heading.lead)}<br></p>
      <p style="margin:0;font-size:26px;font-weight:700;line-height:1.3">${escapeEmailHtml(time)}<br></p>
      <p style="margin:0 0 20px;font-size:16px">${escapeEmailHtml(day)}<br></p>
      ${details.map(([label, value]) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.5;overflow-wrap:anywhere"><span style="color:#666">${escapeEmailHtml(label)}</span><br><strong>${escapeEmailHtml(value)}</strong><br></p>`).join("")}
      <p style="margin:20px 0 0;font-size:14px;line-height:1.6">${escapeEmailHtml(advice[kind])}${hasCalendar ? " Mở tệp đính kèm để thêm lịch này vào điện thoại." : ""}</p>`,
      action,
      links: data.facility && kind !== "CANCELLED"
        ? [{ label: "Chỉ đường", url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.facility.name}, ${data.facility.address}`)}` }]
        : undefined,
    }),
    calendar: hasCalendar ? buildAppointmentCalendar(data) : null,
  };
};
