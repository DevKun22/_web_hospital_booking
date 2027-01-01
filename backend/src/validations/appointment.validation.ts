import { z } from "zod";
import { LIMIT, birthDateField, citizenIdField, optionalText, personNameField, phoneField, requiredText } from "./fields.js";
import { INSURANCE_CODE_MESSAGE, insuranceCodeField, isInsuranceCode, normalizeInsuranceCode } from "../utils/healthInsurance.js";

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD");

export const createAppointmentSchema = z.object({
  dependentProfileId: z.string().uuid("Hồ sơ người thân không hợp lệ").nullable().optional(),
  packageId: z.string().uuid("Gói khám không hợp lệ").nullable().optional(),
  followUpRecordId: z.string().uuid("Lời hẹn tái khám không hợp lệ").nullable().optional(),
  departmentId: z.string().uuid("Chuyên khoa không hợp lệ"),
  doctorId: z.string().uuid("Bác sĩ không hợp lệ"),
  timeSlotId: z.string().uuid("Khung giờ không hợp lệ"),

  patientName: personNameField,
  patientPhone: phoneField,
  // Email là định danh của người đặt lịch và nơi nhận OTP xác nhận; số điện thoại chỉ để cơ sở khám liên hệ.
  patientEmail: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  reason: optionalText("Lý do khám", LIMIT.reason),

  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  dateOfBirth: birthDateField,
  cccd: citizenIdField,
  address: optionalText("Địa chỉ", LIMIT.address),

  hasBHYT: z.boolean().optional(),
  healthInsuranceCode: insuranceCodeField,
  registeredHospital: optionalText("Nơi đăng ký khám ban đầu", LIMIT.hospital),
  allergies: optionalText("Dị ứng", LIMIT.allergies),
  medicalHistory: optionalText("Tiền sử bệnh", LIMIT.clinical),
  familyHistory: optionalText("Tiền sử gia đình", LIMIT.clinical),
  // Đồng ý cho bệnh viện lưu và xử lý thông tin sức khỏe; bắt buộc khi có khai báo
  // dị ứng/tiền sử (kiểm tra ở AppointmentService).
  healthConsent: z.boolean().optional(),
  // Xác nhận điều khoản khi đặt lịch cần OTP (kiểm tra ở LegalService); người đã đăng nhập đã đồng ý lúc đăng nhập.
  termsAccepted: z.boolean().optional(),
  termsVersion: z.string().max(64).optional(),
}).superRefine((value, ctx) => {
  if (value.hasBHYT === true && !value.healthInsuranceCode?.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["healthInsuranceCode"],
      message: "Vui lòng nhập mã thẻ khi người khám có BHYT",
    });
  }
});

// issueSession: client muốn nhận luôn phiên đăng nhập người khám (web qua proxy cookie, mobile lưu token) để khỏi nhập OTP lần hai.
export const verifyAppointmentOtpSchema = z.object({
  otp: z.string().length(6, "Mã OTP gồm đúng 6 số").regex(/^[0-9]+$/, "Mã OTP chỉ gồm chữ số"),
  issueSession: z.boolean().optional(),
  deviceId: z.string().trim().min(1).max(128).optional(),
  deviceName: z.string().trim().min(1).max(128).optional(),
  platform: z.enum(["ios", "android", "web"]).optional(),
  appVersion: z.string().trim().min(1).max(40).optional(),
});

export const abandonPendingAppointmentSchema = z.object({
  holdReleaseToken: z.string().trim().min(32, "Quyền hủy giữ lịch không hợp lệ"),
});

export const cancelAppointmentSchema = z.object({
  reason: requiredText("Lý do hủy", 2, LIMIT.reason),
});

export const rescheduleAppointmentSchema = z.object({
  timeSlotId: z.string().uuid("Khung giờ không hợp lệ"),
  reason: requiredText("Lý do đổi lịch", 2, LIMIT.reason),
});

export const checkInsuranceSchema = z.discriminatedUnion("accepted", [
  z.object({
    accepted: z.literal(true),
    healthInsuranceCode: z.string("Nhập mã trên thẻ").max(50).transform(normalizeInsuranceCode).refine(isInsuranceCode, INSURANCE_CODE_MESSAGE),
    validUntil: dateOnlySchema,
  }),
  z.object({
    accepted: z.literal(false),
    rejectReason: z.string("Nhập lý do không áp dụng").trim().min(3, "Nhập lý do không áp dụng").max(200),
  }),
]);

export const updateAppointmentPatientInfoSchema = z.object({
  patientName: personNameField.optional(),
  patientEmail: z.string().trim().email("Email không hợp lệ").nullable().optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  dateOfBirth: birthDateField,
  cccd: citizenIdField,
  address: optionalText("Địa chỉ", LIMIT.address),
  hasBHYT: z.boolean().optional(),
  healthInsuranceCode: insuranceCodeField,
  registeredHospital: optionalText("Nơi đăng ký khám ban đầu", LIMIT.hospital),
  allergies: optionalText("Dị ứng", LIMIT.allergies),
  medicalHistory: optionalText("Tiền sử bệnh", LIMIT.clinical),
  familyHistory: optionalText("Tiền sử gia đình", LIMIT.clinical),
}).superRefine((value, ctx) => {
  if (value.hasBHYT === true && !value.healthInsuranceCode?.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["healthInsuranceCode"],
      message: "Vui lòng nhập mã thẻ khi người khám có BHYT",
    });
  }
});
