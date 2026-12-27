import { z } from "zod";
import { LIMIT, birthDateField, bloodTypeField, citizenIdField, heightField, optionalText, personNameField, phoneField, requiredText, weightField } from "./fields.js";
import { insuranceCodeField } from "../utils/healthInsurance.js";

const optionalDevice = {
  deviceId: z.string().trim().min(1).max(128).optional(),
  deviceName: z.string().trim().min(1).max(128).optional(),
  platform: z.enum(["ios", "android", "web"]).optional(),
  appVersion: z.string().trim().min(1).max(40).optional(),
};

// Đăng nhập cổng người khám bằng email (định danh duy nhất, nhận OTP). Chưa có tài khoản thì tạo khi xác thực OTP thành công.
export const patientRequestOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  // Xác nhận điều khoản (bắt buộc khi cơ sở đã cấu hình điều khoản; kiểm tra ở LegalService).
  termsAccepted: z.boolean().optional(),
  termsVersion: z.string().max(64).optional(),
});

export const patientVerifyOtpSchema = z.object({
  challengeId: z.string().uuid("Challenge không hợp lệ"),
  otp: z.string().regex(/^\d{6}$/, "OTP phải có 6 chữ số"),
  ...optionalDevice,
});

export const patientRefreshSchema = z.object({
  refreshToken: z.string().min(32, "Refresh token không hợp lệ"),
  ...optionalDevice,
});

export const patientLogoutSchema = z.object({
  refreshToken: z.string().min(32, "Refresh token không hợp lệ"),
});

export const patientPushTokenSchema = z.object({
  pushToken: z.string().trim().min(20).max(4096),
  platform: z.enum(["android", "ios"]),
  appVersion: z.string().trim().min(1).max(40).optional(),
});

export const patientProfileUpdateSchema = z
  .object({
    fullName: personNameField.optional(),
    // Số điện thoại liên hệ, không xác minh (định danh đăng nhập là email nên không đổi được qua hồ sơ).
    phone: phoneField.nullable().optional(),
    dateOfBirth: birthDateField,
    gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
    cccd: citizenIdField,
    address: optionalText("Địa chỉ", LIMIT.address),
    hasBHYT: z.boolean().optional(),
    healthInsuranceCode: insuranceCodeField,
    registeredHospital: optionalText("Nơi đăng ký khám ban đầu", LIMIT.hospital),
    bloodType: bloodTypeField,
    height: heightField,
    weight: weightField,
    allergies: optionalText("Dị ứng", LIMIT.allergies),
    medicalHistory: optionalText("Tiền sử bệnh", LIMIT.clinical),
    familyHistory: optionalText("Tiền sử gia đình", LIMIT.clinical),
    bloodPressure: optionalText("Huyết áp", 40),
    // Cần true khi gửi nội dung dị ứng, tiền sử bệnh hoặc tiền sử gia đình lần đầu.
    healthConsent: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Cần ít nhất một trường để cập nhật",
  });

export const patientCancelAppointmentSchema = z.object({
  reason: requiredText("Lý do hủy", 3, LIMIT.reason),
});

export const patientRescheduleAppointmentSchema = z.object({
  timeSlotId: z.string().uuid("Khung giờ không hợp lệ"),
  reason: z.string().trim().max(LIMIT.reason, "Lý do đổi lịch tối đa 500 ký tự.").optional(),
});

const dependentFields = {
  fullName: personNameField,
  relationship: z.enum(["CHILD", "SPOUSE", "PARENT", "SIBLING", "OTHER"]),
  phone: phoneField.nullable().optional(),
  email: z.string().trim().email("Email không hợp lệ").nullable().optional(),
  dateOfBirth: birthDateField,
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  cccd: citizenIdField,
  address: optionalText("Địa chỉ", LIMIT.address),
  hasBHYT: z.boolean().optional(),
  healthInsuranceCode: insuranceCodeField,
  registeredHospital: optionalText("Nơi đăng ký khám ban đầu", LIMIT.hospital),
  allergies: optionalText("Dị ứng", LIMIT.allergies),
  medicalHistory: optionalText("Tiền sử bệnh", LIMIT.clinical),
  familyHistory: optionalText("Tiền sử gia đình", LIMIT.clinical),
};

const validateDependentInsurance = (
  value: { hasBHYT?: boolean; healthInsuranceCode?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (value.hasBHYT === true && !value.healthInsuranceCode?.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["healthInsuranceCode"],
      message: "Mã thẻ BHYT là bắt buộc khi người thân có BHYT",
    });
  }
};

export const patientDependentCreateSchema = z
  .object({
    ...dependentFields,
    consentConfirmed: z.literal(true, {
      error: "Bạn cần xác nhận quyền quản lý hồ sơ người thân",
    }),
  })
  .superRefine(validateDependentInsurance);

export const patientDependentUpdateSchema = z
  .object({
    ...dependentFields,
    fullName: dependentFields.fullName.optional(),
    relationship: dependentFields.relationship.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Cần ít nhất một trường để cập nhật",
  })
  .superRefine(validateDependentInsurance);

// Xác nhận xóa tài khoản: mã thử thách vừa cấp và OTP 6 số gửi tới email của tài khoản.
export const patientAccountDeletionConfirmSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/),
});
