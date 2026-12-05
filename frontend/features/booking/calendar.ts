// Tệp .ics cho nút "Thêm vào lịch". Giờ khám là giờ Việt Nam, trong tệp ghi theo UTC để lịch ở múi giờ nào cũng đúng.
export type CalendarVisit = { code: string; date: string; startTime: string; endTime: string; title: string; location?: string };

const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const instant = (date: string, time: string) => new Date(`${date.slice(0, 10)}T${time.slice(0, 5)}:00+07:00`);
const text = (value: string) => value.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

export function buildCalendarFile(visit: CalendarVisit, now = new Date()) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DevKunCare//Dat lich//VI",
    "BEGIN:VEVENT",
    `UID:${visit.code}@devkuncare`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(instant(visit.date, visit.startTime))}`,
    `DTEND:${stamp(instant(visit.date, visit.endTime || visit.startTime))}`,
    `SUMMARY:${text(visit.title)}`,
    ...(visit.location ? [`LOCATION:${text(visit.location)}`] : []),
    `DESCRIPTION:${text(`Mã lịch ${visit.code}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function downloadCalendarFile(visit: CalendarVisit) {
  const url = URL.createObjectURL(new Blob([buildCalendarFile(visit)], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `lich-kham-${visit.code}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}
