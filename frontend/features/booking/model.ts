import type { Appointment, DoctorProfile, MedicalPackage } from "@/lib/types";
import type { PublicDepartment } from "@/components/public/public-home-types";
import type { PublicSlot } from "@/lib/public-slots-query";
import { doctorDisplayName } from "@/lib/doctor";

// Ba bước trên trang. Kiểm tra, nhập mã OTP và kết quả nằm trong hộp thoại mở từ bước thông tin.
export type BookingStep = "service" | "schedule" | "details";
export type ServiceMode = "" | "DOCTOR_ONLY" | "PACKAGE";

export type BookingSelection = {
  departmentId: string;
  doctorId: string;
  packageId: string;
  serviceMode: ServiceMode;
  // Người khám: rỗng là bản thân, có giá trị là mã hồ sơ người thân của tài khoản đang đăng nhập.
  dependentId: string;
  // Lời hẹn tái khám đang đặt theo (mã hồ sơ khám cũ); rỗng khi đặt lịch thường.
  followUpRecordId: string;
};

export type BookingDraft = {
  timePeriod?: "MORNING" | "AFTERNOON" | "EVENING";
  date: string;
  timeSlotId: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  reason: string;
  gender: "" | "MALE" | "FEMALE" | "OTHER";
  dateOfBirth: string;
  address: string;
  cccd: string;
  hasBHYT: boolean;
  healthInsuranceCode: string;
  registeredHospital: string;
  allergies: string;
  medicalHistory: string;
  familyHistory: string;
  // Đồng ý cho bệnh viện lưu thông tin sức khỏe; bắt buộc khi có khai báo ở trên.
  healthConsent: boolean;
  // Đồng ý điều khoản (chỉ đòi khi khách chưa đăng nhập và cơ sở đã soạn điều khoản).
  termsAccepted: boolean;
};

// Lịch đã được giữ chỗ, đang chờ xác thực OTP.
export type PendingAppointment = {
  appointmentId: string;
  bookingCode: string;
  patientPhone: string;
  otpDeliveryStatus?: "PENDING" | "SENT" | "FAILED";
  debugOtp?: string;
  expiresIn: number;
  resendAfterSeconds?: number;
  holdExpiresAt?: string | null;
  holdReleaseToken?: string;
  // Lựa chọn tại thời điểm giữ chỗ, để khôi phục phiếu tóm tắt sau khi tải lại trang.
  snapshot?: { selection: BookingSelection; slot: BookingSlot | null; email?: string };
};

export type BookingSlot = PublicSlot;

/**
 * Đặt lịch có bước OTP (và phải đồng ý điều khoản nếu cơ sở khám đã soạn) không? Chỉ người đã đăng nhập đặt cho CHÍNH MÌNH mới bỏ qua;
 * khách và người đặt cho người thân thì không. Khớp `canSkipBookingOtp` của máy chủ.
 */
export const bookingNeedsOtp = (signedIn: boolean, dependentId: string) => !signedIn || Boolean(dependentId);

export type CreateAppointmentResult =
  | { kind: "pending"; pending: PendingAppointment }
  | { kind: "confirmed"; appointment: Appointment };

/** Phản hồi tạo lịch: `otpRequired: false` kèm lịch là đã xác nhận ngay (đã đăng nhập, đặt cho chính mình); còn lại là phiếu chờ OTP. */
export function classifyCreateResult(raw: unknown): CreateAppointmentResult {
  const data = raw as { otpRequired?: boolean; appointment?: Appointment; appointmentId?: string; bookingCode?: string } | null;
  if (data && data.otpRequired === false) {
    if (data.appointment && data.appointment.id) return { kind: "confirmed", appointment: data.appointment };
    throw new Error("Phản hồi tạo lịch không đúng định dạng.");
  }
  if (!data || !data.appointmentId || !data.bookingCode) throw new Error("Phản hồi tạo lịch không đúng định dạng.");
  return { kind: "pending", pending: data as PendingAppointment };
}

export type BookingState = {
  kunSlotCandidate?: string;
  kunSlotCheckFailed?: boolean;
  step: BookingStep;
  selection: BookingSelection;
  draft: BookingDraft;
  // Khung giờ đang chọn (giữ cả giờ để phiếu tóm tắt vẫn hiển thị khi khung giờ đã được giữ chỗ).
  slot: BookingSlot | null;
  // Tài khoản đã được dùng để tự điền thông tin (tránh tự điền lại / lẫn người).
  profileOwnerId: string | null;
  // Đang mở hộp thoại kiểm tra trước khi gửi.
  reviewing: boolean;
  pending: PendingAppointment | null;
  verified: Appointment | null;
  otp: string;
  // Thời điểm (ms) được phép gửi lại OTP; 0 khi không có phiếu chờ.
  resendAt: number;
  submitting: boolean;
  notice: string;
  error: string;
  // Mã lỗi nghiệp vụ của máy chủ đi kèm `error` (vd. DUPLICATE_SAME_DAY), để giao diện đưa ra hướng xử lý.
  errorCode: string;
  // Số lần báo lỗi/thông báo: tăng mỗi lần dù nội dung giống lần trước, để thông báo lặp lại vẫn hiện (bấm lại mà lỗi vẫn còn).
  errorSeq: number;
  noticeSeq: number;
  // Lỗi gắn với ô Email (email bị từ chối): hiện ngay dưới ô, xóa khi người dùng sửa email.
  emailError: string;
  // Các ô ở bước thông tin đã rời ô ít nhất một lần: chỉ ô đã chạm tới mới hiện lỗi hoặc dấu đúng.
  touched: string[];
  // Số lần bấm gửi mà còn ô sai: lớn hơn 0 thì hiện lỗi mọi ô, đổi giá trị để đưa tiêu điểm tới ô sai đầu tiên.
  submitAttempts: number;
  // Lỗi chọn thiếu ở bước dịch vụ hoặc ngày giờ: hiện ngay tại bước, xóa khi người dùng đổi lựa chọn.
  stepError: string;
  // Lỗi mã OTP (sai, hết hạn, thiếu số): hiện ngay dưới ô nhập mã, xóa khi nhập lại.
  otpError: string;
  // Thời điểm (ms) hết bị giới hạn tần suất; 0 khi không bị giới hạn. Nút gửi bị khóa và đếm ngược tới mốc này.
  cooldownUntil: number;
};

export type BookingCatalog = {
  departments: PublicDepartment[];
  doctors: DoctorProfile[];
  packages: MedicalPackage[];
};

export const DEPENDENT_RELATIONSHIPS: Record<string, string> = { CHILD: "Con", SPOUSE: "Vợ/chồng", PARENT: "Cha/mẹ", SIBLING: "Anh/chị/em", OTHER: "Khác" };

export const STEP_ORDER: readonly BookingStep[] = ["service", "schedule", "details"];

export const stepIndex = (step: BookingStep) => STEP_ORDER.indexOf(step);

export const todayInVietnam = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

export const initialSelection: BookingSelection = {
  departmentId: "",
  doctorId: "",
  packageId: "",
  serviceMode: "",
  dependentId: "",
  followUpRecordId: "",
};

// Ngày mặc định để rỗng khi dựng giao diện trên máy chủ; trình duyệt điền ngày hôm nay sau khi tải (tránh lệch khi hydrate).
export const createInitialDraft = (date = ""): BookingDraft => ({
  date,
  timeSlotId: "",
  patientName: "",
  patientPhone: "",
  patientEmail: "",
  reason: "",
  gender: "",
  dateOfBirth: "",
  address: "",
  cccd: "",
  hasBHYT: false,
  healthInsuranceCode: "",
  registeredHospital: "",
  allergies: "",
  medicalHistory: "",
  familyHistory: "",
  healthConsent: false,
  termsAccepted: false,
});

export const createInitialState = (): BookingState => ({
  step: "service",
  selection: initialSelection,
  draft: createInitialDraft(),
  slot: null,
  profileOwnerId: null,
  reviewing: false,
  pending: null,
  verified: null,
  otp: "",
  resendAt: 0,
  submitting: false,
  notice: "",
  error: "",
  errorCode: "",
  errorSeq: 0,
  noticeSeq: 0,
  emailError: "",
  touched: [],
  submitAttempts: 0,
  stepError: "",
  otpError: "",
  cooldownUntil: 0,
});

export { doctorDisplayName } from "@/lib/doctor";

export const hasHealthDeclaration = (draft: BookingDraft) =>
  Boolean(draft.allergies.trim() || draft.medicalHistory.trim() || draft.familyHistory.trim());

export const doctorsFor = (catalog: BookingCatalog, departmentId: string) =>
  departmentId ? catalog.doctors.filter((item) => item.department.id === departmentId) : catalog.doctors;

export const packagesFor = (catalog: BookingCatalog, departmentId: string) =>
  departmentId
    ? catalog.packages.filter((item) => !item.department?.id || item.department.id === departmentId)
    : catalog.packages;

// Chi phí tạm tính: theo gói khi chọn gói (không cộng phí khám của bác sĩ), theo phí khám của bác sĩ khi khám theo bác sĩ.
export const estimateCost = (selection: BookingSelection, catalog: BookingCatalog) => {
  const doctor = catalog.doctors.find((item) => item.id === selection.doctorId);
  const doctorName = doctor ? doctorDisplayName(doctor) : "";
  if (selection.serviceMode === "PACKAGE") {
    const pack = catalog.packages.find((item) => item.id === selection.packageId);
    return pack ? { packageName: pack.name, doctorName, price: pack.basePrice, serviceFee: pack.serviceFee, total: pack.finalPrice } : null;
  }
  return selection.serviceMode === "DOCTOR_ONLY" && doctor ? { doctorName, price: doctor.consultationFee, total: doctor.consultationFee } : null;
};

/**
 * Hướng xử lý cho lỗi gửi đặt lịch theo mã lỗi của máy chủ: `reschedule` gợi ý chọn lại ngày hoặc giờ, `appointments` gợi ý xem lại
 * lịch hẹn đang có. Mã chưa biết thì không có gợi ý (chỉ hiện nội dung máy chủ trả).
 */
export const bookingFailureHints = (code: string) => ({
  reschedule: ["DUPLICATE_SAME_DAY", "TIME_OVERLAP", "SLOT_UNAVAILABLE", "BOOKING_NOT_OPEN", "BOOKING_TOO_SOON"].includes(code),
  appointments: ["DUPLICATE_SAME_DAY", "TIME_OVERLAP", "ACTIVE_LIMIT"].includes(code),
});

/**
 * Mã lỗi gửi đặt lịch dùng cho giao diện. Giờ vừa bị người khác đặt là `SLOT_UNAVAILABLE`; bản máy chủ cũ trả 409 không kèm mã riêng
 * (mã mặc định REQUEST_FAILED) cho trường hợp này nên cũng được coi là giờ không còn trống.
 */
export const bookingFailureCode = (failure: { status: number; code?: string }) =>
  failure.code === "SLOT_UNAVAILABLE" || (failure.status === 409 && (!failure.code || failure.code === "REQUEST_FAILED"))
    ? "SLOT_UNAVAILABLE"
    : failure.code ?? "";
