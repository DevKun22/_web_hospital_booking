import { z } from "zod";
import { insuranceCodeField } from "../utils/healthInsurance.js";

const phoneRegex = /^(0|\+84)[0-9]{9,10}$/;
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
    fullName: z.string().trim().min(2).max(120).optional(),
    // Số điện thoại liên hệ, không xác minh (định danh đăng nhập là email nên không đổi được qua hồ sơ).
    phone: z.string().trim().regex(phoneRegex, "Số điện thoại không hợp lệ").nullable().optional(),
    dateOfBirth: z.string().date().nullable().optional(),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
    cccd: z.string().trim().min(9).max(20).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    hasBHYT: z.boolean().optional(),
    healthInsuranceCode: insuranceCodeField,
    registeredHospital: z.string().trim().max(200).nullable().optional(),
    bloodType: z.string().trim().max(10).nullable().optional(),
    height: z.number().positive().max(300).nullable().optional(),
    weight: z.number().positive().max(500).nullable().optional(),
    allergies: z.string().trim().max(2000).nullable().optional(),
    medicalHistory: z.string().trim().max(5000).nullable().optional(),
    familyHistory: z.string().trim().max(5000).nullable().optional(),
    bloodPressure: z.string().trim().max(40).nullable().optional(),
    // Cần true khi gửi nội dung dị ứng, tiền sử bệnh hoặc tiền sử gia đình lần đầu.
    healthConsent: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Cần ít nhất một trường để cập nhật",
  });

export const patientCancelAppointmentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const patientRescheduleAppointmentSchema = z.object({
  timeSlotId: z.string().uuid("Khung giờ không hợp lệ"),
  reason: z.string().trim().max(500).optional(),
});

const dependentFields = {
  fullName: z.string().trim().min(2).max(120),
  relationship: z.enum(["CHILD", "SPOUSE", "PARENT", "SIBLING", "OTHER"]),
  phone: z.string().trim().regex(phoneRegex, "Số điện thoại không hợp lệ").nullable().optional(),
  email: z.string().trim().email("Email không hợp lệ").nullable().optional(),
  dateOfBirth: z.string().date().nullable().optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  cccd: z.string().trim().min(9).max(20).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  hasBHYT: z.boolean().optional(),
  healthInsuranceCode: insuranceCodeField,
  registeredHospital: z.string().trim().max(200).nullable().optional(),
  allergies: z.string().trim().max(2000).nullable().optional(),
  medicalHistory: z.string().trim().max(5000).nullable().optional(),
  familyHistory: z.string().trim().max(5000).nullable().optional(),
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
