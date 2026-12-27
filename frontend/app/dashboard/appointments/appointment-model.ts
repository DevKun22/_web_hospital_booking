import { appointmentStatusLabel } from "@/lib/appointment-status";
import { formatVietnamDate, formatVietnamDateTime, getVietnamDateInput } from "@/lib/date";
import type { Appointment, AppointmentStatus, DoctorProfile } from "@/lib/types";

// Lịch hẹn: nhãn, biểu mẫu thông tin người khám và phép chuyển đổi tách khỏi trang.

export const today = () => getVietnamDateInput();

export const doctorName = (doctor: DoctorProfile | Appointment["doctor"]) =>
  [doctor.title, doctor.user.fullName].filter(Boolean).join(" ");

export const isCancelled = (status: AppointmentStatus) => status.startsWith("CANCELLED");

export type PatientInfoForm = {
  patientName: string;
  patientEmail: string;
  gender: "" | "MALE" | "FEMALE" | "OTHER";
  dateOfBirth: string;
  cccd: string;
  address: string;
  hasBHYT: boolean;
  healthInsuranceCode: string;
  registeredHospital: string;
  allergies: string;
  medicalHistory: string;
  familyHistory: string;
};

export const emptyPatientInfoForm: PatientInfoForm = {
  patientName: "",
  patientEmail: "",
  gender: "",
  dateOfBirth: "",
  cccd: "",
  address: "",
  hasBHYT: false,
  healthInsuranceCode: "",
  registeredHospital: "",
  allergies: "",
  medicalHistory: "",
  familyHistory: "",
};

export const toDateInputValue = (value: string | null) => (value ? value.slice(0, 10) : "");

export const buildPatientInfoForm = (appointment: Appointment): PatientInfoForm => ({
  patientName: appointment.patientName,
  patientEmail: appointment.patientEmail || "",
  gender: appointment.patientGender || "",
  dateOfBirth: toDateInputValue(appointment.patientDateOfBirth),
  cccd: appointment.patientCccd || "",
  address: appointment.patientAddress || "",
  hasBHYT: appointment.hasBHYT,
  healthInsuranceCode: appointment.healthInsuranceCode || "",
  registeredHospital: appointment.registeredHospital || "",
  allergies: appointment.allergies || "",
  medicalHistory: appointment.medicalHistory || "",
  familyHistory: appointment.familyHistory || "",
});

// Dữ liệu gửi máy chủ khi cập nhật thông tin tiếp nhận: chuỗi trống thành null; không có BHYT thì bỏ mã thẻ và nơi đăng ký.
export const buildPatientInfoPayload = (form: PatientInfoForm) => ({
  patientName: form.patientName.trim(),
  patientEmail: form.patientEmail.trim() || null,
  gender: form.gender || null,
  dateOfBirth: form.dateOfBirth || null,
  cccd: form.cccd.trim() || null,
  address: form.address.trim() || null,
  hasBHYT: form.hasBHYT,
  healthInsuranceCode: form.hasBHYT ? form.healthInsuranceCode.trim() : null,
  registeredHospital: form.hasBHYT ? form.registeredHospital.trim() || null : null,
  allergies: form.allergies.trim() || null,
  medicalHistory: form.medicalHistory.trim() || null,
  familyHistory: form.familyHistory.trim() || null,
});

export const insuranceStatusDisplay = {
  NONE: { label: "Không có thẻ", tone: "neutral" },
  UNCHECKED: { label: "Chưa đối chiếu", tone: "warn" },
  VERIFIED: { label: "Đã đối chiếu", tone: "good" },
  REJECTED: { label: "Không áp dụng", tone: "bad" },
} as const;

/** Dòng nói rõ ai đối chiếu, lúc nào, hạn thẻ hoặc lý do từ chối. */
export const insuranceCheckNote = (appointment: Pick<Appointment, "insuranceCheckedAt" | "insuranceCheckedByName" | "insuranceValidUntil" | "insuranceRejectReason">) => {
  if (!appointment.insuranceCheckedAt) return "";
  const result = appointment.insuranceRejectReason || (appointment.insuranceValidUntil ? `Hạn đến ${formatVietnamDate(appointment.insuranceValidUntil)}` : "");
  return [result, [appointment.insuranceCheckedByName, formatVietnamDateTime(appointment.insuranceCheckedAt)].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
};

export const canEditPatientInfoStatus = (status: AppointmentStatus) =>
  ["PENDING_CONFIRM", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED"].includes(status);

// Các trạng thái hiếm gặp gom vào một ô chọn để dãy tab gọn.
export const otherStatuses = (["PENDING_OTP", "RESCHEDULED", "NO_SHOW", "CANCELLED_BY_PATIENT", "CANCELLED_BY_DOCTOR", "CANCELLED_BY_ADMIN"] as const).map(
  (value) => ({ value: value as AppointmentStatus, label: appointmentStatusLabel[value] }),
);

// "Cần xử lý" là hàng đợi mặc định: ca đang khám, người đã đến chờ, lịch đã xác nhận, lịch chờ xác nhận theo thứ tự ưu tiên.
export const ACTIVE_TAB = "ACTIVE";
// Chờ xác nhận, chờ tiếp nhận, đang khám và chờ lập hóa đơn đã có ô việc cần làm ở trên nên không lặp lại ở dãy tab.
// "Mới đặt": mọi lịch xếp theo giờ đặt, để tìm lịch vừa vào.
export const NEW_TAB = "NEW";
export const PENDING_INVOICE_TAB = "PENDING_INVOICE";
export const mainStatusTabs = [
  { id: ACTIVE_TAB, label: "Cần xử lý" },
  { id: NEW_TAB, label: "Mới đặt" },
  { id: "all", label: "Tất cả" },
  { id: "CHECKED_IN", label: appointmentStatusLabel.CHECKED_IN },
  { id: "COMPLETED", label: appointmentStatusLabel.COMPLETED },
];

/** "Mới đặt 10 phút" cho lịch đặt trong 24 giờ qua còn chờ tiếp đón. */
export const freshBookingLabel = (appointment: Appointment, now = Date.now()) => {
  if (!appointment.createdAt || !["PENDING_CONFIRM", "CONFIRMED"].includes(appointment.status)) return "";
  const minutes = Math.max(1, Math.round((now - new Date(appointment.createdAt).getTime()) / 60_000));
  if (minutes >= 24 * 60) return "";
  return minutes < 60 ? `Mới đặt ${minutes} phút` : `Mới đặt ${Math.floor(minutes / 60)} giờ`;
};

/** Nhóm theo ngày khám của một dòng, khớp thứ tự máy chủ trả về ở "Cần xử lý" và các tab không lọc ngày. */
export const dayGroupLabel = (appointment: Appointment, activeQueue: boolean, todayDate = today()) => {
  const date = appointment.appointmentDate.slice(0, 10);
  if (date === todayDate) return `Hôm nay, ${date.slice(8, 10)}/${date.slice(5, 7)}`;
  if (date < todayDate) return activeQueue ? "Quá hạn, chưa xử lý" : "Đã qua";
  return activeQueue ? "Sắp tới" : "Ngày mai trở đi";
};
