import type { Appointment, AppointmentStatus } from "@/lib/types";

// Ngày làm việc của bác sĩ: chia nhóm lịch hôm nay và chọn ca tiếp theo, cùng thứ tự ưu tiên với app.

export type VisitTab = "waiting" | "progress" | "done" | "missed";

/** Mỗi lịch thuộc đúng một nhóm, nên các nhóm cộng lại luôn bằng tổng. */
export const visitTabOf = (status: AppointmentStatus): VisitTab => {
  if (status === "IN_PROGRESS") return "progress";
  if (status === "COMPLETED") return "done";
  if (status === "NO_SHOW" || status === "RESCHEDULED" || status.startsWith("CANCELLED")) return "missed";
  return "waiting";
};

const NEXT_ORDER: AppointmentStatus[] = ["IN_PROGRESS", "CHECKED_IN", "CONFIRMED", "PENDING_CONFIRM"];

type Visit = Pick<Appointment, "status" | "startTime" | "timeGroup">;

/** Ca đang khám, rồi người đã đến, rồi lịch gần giờ nhất; bỏ lịch đã quá giờ. */
export const nextVisitOf = <T extends Visit>(visits: T[]): T | null => {
  const open = visits.filter((item) => !item.timeGroup || item.timeGroup === "UPCOMING");
  for (const status of NEXT_ORDER) {
    const found = open.filter((item) => item.status === status).sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
    if (found) return found;
  }
  return null;
};
