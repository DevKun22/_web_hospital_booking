import type { Prisma } from "../../generated/prisma/client.js";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { getVietnamNowParts, getVietnamToday } from "./time.js";

// Nơi duy nhất quyết định một lịch hẹn còn hiệu lực đến lúc nào và đang thuộc nhóm nào.
// Web, app, Kun và việc xóa tài khoản đều dựa vào đây, không nơi nào tự tính lại từ ngày giờ khám.

type Timed = { status: AppointmentStatus; appointmentDate: Date; endTime: string };

const WAITING: readonly AppointmentStatus[] = ["PENDING_OTP", "PENDING_CONFIRM", "CONFIRMED"];
const ARRIVED: readonly AppointmentStatus[] = ["CHECKED_IN", "IN_PROGRESS"];

/** Các trạng thái chưa đóng: lịch vẫn chờ khám, hoặc đã quá giờ mà chưa ai ghi nhận. */
export const OPEN_APPOINTMENT_STATUSES: AppointmentStatus[] = [...WAITING, ...ARRIVED];

/**
 * Mốc cuối lịch còn được coi là "sắp tới"; null khi lịch đã đóng (đã khám, đã hủy, đã dời, vắng mặt).
 * Chưa đến khám thì tính đến hết khung giờ; đã tiếp nhận thì đến hết ngày khám, vì buổi khám có thể kéo dài.
 */
export const activeUntilOf = (item: Timed): string | null => {
  const day = item.appointmentDate.toISOString().slice(0, 10);
  if (WAITING.includes(item.status)) return new Date(`${day}T${item.endTime}:00+07:00`).toISOString();
  if (ARRIVED.includes(item.status)) return new Date(Date.parse(`${day}T00:00:00+07:00`) + 24 * 3_600_000).toISOString();
  return null;
};

export type AppointmentGroup = "UPCOMING" | "OVERDUE" | "UNCLOSED" | "DONE" | "NO_SHOW" | "MOVED" | "CANCELLED";

/** OVERDUE: quá giờ mà chưa ghi nhận đến khám. UNCLOSED: đã đến nhưng qua ngày vẫn chưa ghi nhận khám xong. */
export const appointmentGroupOf = (item: Timed, now = new Date()): AppointmentGroup => {
  const until = activeUntilOf(item);
  if (until) {
    if (now.getTime() < Date.parse(until)) return "UPCOMING";
    return ARRIVED.includes(item.status) ? "UNCLOSED" : "OVERDUE";
  }
  if (item.status === "COMPLETED") return "DONE";
  if (item.status === "RESCHEDULED") return "MOVED";
  return item.status === "NO_SHOW" ? "NO_SHOW" : "CANCELLED";
};

/** Cùng quy tắc với appointmentGroupOf, viết thành điều kiện truy vấn: lịch chưa đóng đã quá giờ (OVERDUE, UNCLOSED). */
export const pastDueWhere = (now = new Date()): Prisma.AppointmentWhereInput => {
  const today = getVietnamToday(now);
  return {
    OR: [
      { status: { in: OPEN_APPOINTMENT_STATUSES }, appointmentDate: { lt: today } },
      { status: { in: [...WAITING] }, appointmentDate: today, endTime: { lte: getVietnamNowParts(now).time } },
    ],
  };
};
