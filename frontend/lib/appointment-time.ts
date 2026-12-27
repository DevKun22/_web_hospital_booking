import { ACTIVE_APPOINTMENT_STATUSES, CANCELLABLE_APPOINTMENT_STATUSES } from "@/lib/patient-status";

// Giờ khám luôn là giờ Việt Nam, kể cả khi trình duyệt đặt múi giờ khác. Cùng luật với ứng dụng Android.
type Timed = { appointmentDate: string; startTime: string; endTime: string; status: string };

const at = (date: string, time: string) => new Date(`${date.slice(0, 10)}T${time || "00:00"}:00+07:00`);

export const appointmentStart = (item: Timed) => at(item.appointmentDate, item.startTime);
export const appointmentEnd = (item: Timed) => at(item.appointmentDate, item.endTime || item.startTime);

/** Đã tới giờ hẹn. Chưa tới giờ thì chưa thể ghi "Không đến khám"; máy chủ cũng chặn như vậy. */
export const hasAppointmentStarted = (item: Timed, now = new Date()) => now >= appointmentStart(item);

type Lasting = { status: string; activeUntil?: string | null };

/** Quá giờ mà chưa được ghi nhận. Mốc `activeUntil` do máy chủ tính một lần cho web, app và Kun; ở đây chỉ so với giờ hiện tại. */
export const isOverdueAppointment = (item: Lasting, now = new Date()) =>
  ACTIVE_APPOINTMENT_STATUSES.has(item.status) && Boolean(item.activeUntil) && now >= new Date(item.activeUntil!);

/** Lịch còn chờ khám. */
export const isUpcomingAppointment = (item: Lasting, now = new Date()) =>
  ACTIVE_APPOINTMENT_STATUSES.has(item.status) && !isOverdueAppointment(item, now);

/** Trạng thái tự đổi giờ theo dữ liệu máy chủ: còn đổi được, hết hạn, hết lượt, hoặc không áp dụng. */
export function rescheduleState(item: { reschedule?: { remaining: number; deadline: string } | null }, now = new Date()): "open" | "expired" | "used" | "none" {
  if (!item.reschedule) return "none";
  if (now >= new Date(item.reschedule.deadline)) return "expired";
  return item.reschedule.remaining > 0 ? "open" : "used";
}

/** Máy chủ từ chối tự hủy sau mốc `cancelDeadline`; thiếu mốc thì chỉ biết lịch chưa bắt đầu. */
export function cancelState(item: Timed & { cancelDeadline?: string | null }, now = new Date()): "open" | "expired" | "none" {
  if (!CANCELLABLE_APPOINTMENT_STATUSES.has(item.status)) return "none";
  const deadline = item.cancelDeadline ? new Date(item.cancelDeadline) : appointmentStart(item);
  return now < deadline ? "open" : "expired";
}
