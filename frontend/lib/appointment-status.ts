import type { DsTone } from "@/components/ds";
import { APPOINTMENT_STATUS } from "@/lib/patient-status";
import type { AppointmentStatus } from "@/lib/types";

// Trang quản trị dùng chung nhãn với cổng người khám, chỉ khác cách gọi người đã hủy.
export const appointmentStatusLabel = {
  ...Object.fromEntries(Object.entries(APPOINTMENT_STATUS).map(([status, { label }]) => [status, label])),
  CANCELLED_BY_PATIENT: "Người khám đã hủy",
} as Record<AppointmentStatus, string>;

export const appointmentStatusTone = (status: AppointmentStatus): DsTone => {
  if (status === "IN_PROGRESS" || status === "CONFIRMED") return "info";
  if (status === "COMPLETED") return "good";
  if (status === "CHECKED_IN" || status === "PENDING_CONFIRM") return "warn";
  if (status.startsWith("CANCELLED") || status === "NO_SHOW") return "bad";
  return "neutral";
};
