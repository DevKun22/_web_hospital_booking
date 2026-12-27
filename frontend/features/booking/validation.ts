import { insuranceCodeError } from "@/lib/health-insurance";
import { citizenIdError, MIN_BIRTH_DATE, personNameError, phoneError } from "@/lib/person-fields";
import { hasHealthDeclaration, type BookingDraft, type BookingSelection } from "@/features/booking/model";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Chỉ giữ chữ số (và dấu + đầu), tối đa 10 số hoặc +84 và 9 số.
export const sanitizePhoneInput = (value: string) => {
  const trimmed = value.trim();
  const keepPlus = trimmed.startsWith("+") ? "+" : "";
  return `${keepPlus}${trimmed.replace(/\D/g, "")}`.slice(0, keepPlus ? 12 : 10);
};

// Mỗi hàm trả về thông báo lỗi tiếng Việt, hoặc chuỗi rỗng khi hợp lệ.
export const validateService = (selection: BookingSelection) => {
  if (!selection.departmentId) return "Vui lòng chọn chuyên khoa.";
  if (!selection.serviceMode) return "Vui lòng chọn khám theo bác sĩ hoặc một gói khám.";
  if (selection.serviceMode === "PACKAGE" && !selection.packageId) return "Vui lòng chọn gói khám phù hợp.";
  if (!selection.doctorId) return "Vui lòng chọn bác sĩ.";
  return "";
};

export const validateSchedule = (draft: BookingDraft, today: string) => {
  if (!draft.date) return "Vui lòng chọn ngày khám.";
  if (draft.date < today) return "Ngày khám không được nhỏ hơn ngày hiện tại.";
  if (!draft.timeSlotId) return "Vui lòng chọn khung giờ khám.";
  return "";
};

// Các ô ở bước thông tin có kiểm tra riêng; mỗi ô trả thông báo gắn đúng tại ô đó.
export type DetailField = "patientName" | "patientEmail" | "patientPhone" | "dateOfBirth" | "cccd" | "healthInsuranceCode" | "healthConsent";
export type DetailErrors = Partial<Record<DetailField, string>>;

export const validateDetailFields = (draft: BookingDraft, today: string): DetailErrors => {
  const errors: DetailErrors = {};
  const nameError = personNameError(draft.patientName);
  if (nameError) errors.patientName = nameError;
  // Email là định danh của người khám: nhận mã OTP và dùng để đăng nhập xem lại lịch hẹn.
  const email = draft.patientEmail.trim();
  if (!email) errors.patientEmail = "Nhập email để nhận mã OTP và xem lại lịch hẹn.";
  else if (!EMAIL_PATTERN.test(email)) errors.patientEmail = "Email chưa đúng định dạng.";
  const phone = draft.patientPhone.trim();
  if (!phone) errors.patientPhone = "Nhập số điện thoại để cơ sở khám liên hệ.";
  else if (phoneError(phone)) errors.patientPhone = phoneError(phone);
  if (draft.dateOfBirth && draft.dateOfBirth >= today) errors.dateOfBirth = "Ngày sinh phải trước ngày hôm nay.";
  else if (draft.dateOfBirth && draft.dateOfBirth < MIN_BIRTH_DATE) errors.dateOfBirth = "Ngày sinh phải từ năm 1900 trở đi.";
  const cccdError = citizenIdError(draft.cccd);
  if (cccdError) errors.cccd = cccdError;
  const insuranceError = draft.hasBHYT ? insuranceCodeError(draft.healthInsuranceCode) : "";
  if (insuranceError) errors.healthInsuranceCode = insuranceError;
  if (hasHealthDeclaration(draft) && !draft.healthConsent) {
    errors.healthConsent = "Đồng ý cho lưu thông tin sức khỏe đã khai, hoặc xóa phần dị ứng và tiền sử.";
  }
  return errors;
};

export const validateDetails = (draft: BookingDraft, today: string) => Object.values(validateDetailFields(draft, today))[0] ?? "";

export const validateOtp = (otp: string) => (/^[0-9]{6}$/.test(otp) ? "" : "Mã OTP gồm đúng 6 chữ số.");
