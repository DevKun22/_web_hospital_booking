import type { AppointmentStatus } from "../../../../generated/prisma/enums.js";
import { parseVietnameseDateTime } from "../nlu/datetime.parser.js";
import { foldVietnamese } from "../rules/text-normalizer.js";

// Một nơi duy nhất trả lời hai câu hỏi về lịch hẹn: lịch này đang ở nhóm nào, và người dùng đang nhắc tới lịch nào.
// Lịch chỉ được coi là "đã nhắc" khi điều người dùng nói khớp với dữ liệu thật của lịch đó; phần không hiểu thì báo `unclear`
// để nơi gọi hỏi lại, không lấy đại lịch còn lại.

export type AppointmentGroup = "UPCOMING" | "MISSED" | "DONE" | "MOVED" | "CANCELLED";

export const appointmentGroupOf = (status: AppointmentStatus, day: string, today: string): AppointmentGroup => {
  if (status === "COMPLETED") return "DONE";
  if (status === "RESCHEDULED") return "MOVED";
  if (status === "NO_SHOW") return "MISSED";
  if (status.startsWith("CANCELLED")) return "CANCELLED";
  return day >= today ? "UPCOMING" : "MISSED";
};

type Appointment = {
  bookingCode: string;
  appointmentDate: Date;
  startTime: string;
  doctor?: { user?: { fullName: string | null } | null } | null;
  department?: { name: string } | null;
};

export type Mention<T> = {
  /** Có nói rõ một lịch (mã, ngày, giờ, bác sĩ, khoa). */
  said: boolean;
  /** Có phần không hiểu được: không được tự chọn lịch thay người dùng. */
  unclear: boolean;
  matches: T[];
};

const CODE = /\bbk\d{14}\b/;
const NUMERIC_DAY = /(?<![\d:])(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?(?![\d:])/;
const DAY_MONTH = /\b(\d{1,2}) thang (\d{1,2})(?: nam (\d{4}))?\b/;
// "lịch 21", "ngày 21", "hôm mùng 5". Số đi kèm giờ, người hay lịch ("lịch 2 giờ", "hủy 2 lịch") không phải là ngày.
const SPOKEN_DAY = /\b(?:lich|hen|kham|ngay|hom|mung|mong)(?: (?:ngay|hom|mung|mong))* (\d{1,2})\b(?!\s*(?:h|g|gio|phut|nguoi|lich|ngay|thang)\b|[:\d])/;
const DOCTOR = /\b(?:bac si|bs) (.+)$/;
const FILLERS = new Set(
  "huy bo doi dat lich hen kham cuoc buoi ngay hom gio luc vao cua toi minh em anh chi con giup gium ho voi bac si bs khoa cho muon can xin vui long lam on kun ban duoc khong ko nhe nha di a oi da nua cai mot nay mai xem tra cuu co la thi va".split(" "),
);

const wordsOf = (text: string) => text.match(/[a-z0-9]+/g) ?? [];
const hasPhrase = (text: string, phrase: string) => ` ${wordsOf(text).join(" ")} `.includes(` ${phrase} `);

const dayMatcher = (folded: string, today: string): { test: (day: string) => boolean; rest: string } | null => {
  const explicit = folded.match(NUMERIC_DAY) ?? folded.match(DAY_MONTH) ?? folded.match(SPOKEN_DAY);
  if (explicit) {
    const [day, month, year] = [explicit[1], explicit[2], explicit[3]].map((part) => (part ? Number(part) : undefined));
    return {
      test: (iso) => {
        const [y, m, d] = iso.split("-").map(Number);
        return d === day && (!month || m === month) && (!year || y === year);
      },
      rest: folded.replace(explicit[0], " "),
    };
  }
  const { date } = parseVietnameseDateTime(folded, today);
  return date ? { test: (iso) => iso === date, rest: folded.replace(/\b(thu (hai|ba|tu|nam|sau|bay|[2-7])|t[2-7]|chu nhat|cn|tuan (sau|toi|nay)|kia|mot)\b/g, " ") } : null;
};

export const mentionedAppointments = <T extends Appointment>(items: T[], text: string, today: string): Mention<T> => {
  let rest = foldVietnamese(text).replace(/[,.;!?]/g, " ").replace(/\s+/g, " ").trim();
  const code = rest.match(CODE)?.[0];
  if (code) return { said: true, unclear: false, matches: items.filter((item) => item.bookingCode.toLowerCase() === code) };

  const tests: ((item: T) => boolean)[] = [];
  const { preferredTime, timePeriod } = parseVietnameseDateTime(text, today);
  const day = dayMatcher(rest, today);
  if (day) {
    tests.push((item) => day.test(item.appointmentDate.toISOString().slice(0, 10)));
    rest = day.rest;
  }
  if (preferredTime) {
    tests.push((item) => item.startTime === preferredTime);
    rest = rest.replace(/\d{1,2}\s*(?:(?:gio|h|g)\s*(?:\d{1,2}|ruoi)?|:\d{2})/, " ");
  } else if (timePeriod) {
    const [from, to] = { MORNING: ["00:00", "12:00"], AFTERNOON: ["12:00", "18:00"], EVENING: ["18:00", "24:00"] }[timePeriod];
    tests.push((item) => item.startTime >= from && item.startTime < to);
  }
  if (preferredTime || timePeriod) rest = rest.replace(/\b(sang|trua|chieu|toi|dem)\b/g, " ");

  const nameOf = (item: T) => wordsOf(foldVietnamese(item.doctor?.user?.fullName ?? ""));
  const spoken = rest;
  // Tên một chữ chỉ nhận khi đứng sau "bác sĩ": bỏ dấu thì "hủy" trùng tên "Huy".
  const afterDoctor = spoken.match(DOCTOR)?.[1];
  const byDoctor = (item: T) => {
    const name = nameOf(item);
    return (name.length > 1 && hasPhrase(spoken, name.slice(-2).join(" "))) || Boolean(afterDoctor && name.length && hasPhrase(afterDoctor, name[name.length - 1]));
  };
  const named = items.filter(byDoctor);
  if (named.length || afterDoctor) {
    tests.push(byDoctor);
    const known = new Set(named.flatMap(nameOf));
    rest = wordsOf(rest).filter((word) => !known.has(word)).join(" ");
  }
  const departmentOf = (item: T) => foldVietnamese(item.department?.name ?? "").replace(/^khoa /, "");
  // Có gõ dấu thì so cả dấu: "răng hàm mặt" không phải Khoa mắt.
  const typed = text.normalize("NFC").toLowerCase();
  const accented = foldVietnamese(typed) !== typed;
  const accentedName = (item: T) => (item.department?.name ?? "").normalize("NFC").toLowerCase().replace(/^khoa /, "");
  const departments = [...new Set(items.filter((item) => !accented || typed.includes(accentedName(item))).map(departmentOf))].filter((name) => name && hasPhrase(rest, name));
  if (departments.length) {
    tests.push((item) => departments.includes(departmentOf(item)));
    for (const name of departments) rest = rest.replace(name, " ");
  }

  return {
    said: tests.length > 0,
    unclear: wordsOf(rest).some((word) => !FILLERS.has(word)),
    matches: tests.length ? items.filter((item) => tests.every((test) => test(item))) : [],
  };
};
