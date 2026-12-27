import { z } from "zod";
import { INSURANCE_CODE_MESSAGE, insuranceCodeField, isInsuranceCode, normalizeInsuranceCode } from "../utils/healthInsurance.js";

const phoneRegex = /^(0|\+84)[0-9]{9,10}$/;
const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngay phai co dinh dang YYYY-MM-DD");

export const createAppointmentSchema = z.object({
  dependentProfileId: z.string().uuid("Hồ sơ người thân không hợp lệ").nullable().optional(),
  packageId: z.string().uuid("Goi kham khong hop le").nullable().optional(),
  departmentId: z.string().uuid("Chuyen khoa khong hop le"),
  doctorId: z.string().uuid("Bac si khong hop le"),
  timeSlotId: z.string().uuid("Khung gio khong hop le"),

  patientName: z.string().trim().min(2, "Ho ten toi thieu 2 ky tu"),
  patientPhone: z.string().regex(phoneRegex, "So dien thoai khong hop le"),
  // Email là định danh của người đặt lịch và nơi nhận OTP xác nhận; số điện thoại chỉ để cơ sở khám liên hệ.
  patientEmail: z.string().trim().toLowerCase().email("Email khong hop le"),
  reason: z.string().trim().nullable().optional(),

  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  dateOfBirth: dateOnlySchema.nullable().optional(),
  cccd: z.string().trim().nullable().optional(),
  address: z.string().trim().nullable().optional(),

  hasBHYT: z.boolean().optional(),
  healthInsuranceCode: insuranceCodeField,
  registeredHospital: z.string().trim().nullable().optional(),
  allergies: z.string().trim().nullable().optional(),
  medicalHistory: z.string().trim().nullable().optional(),
  familyHistory: z.string().trim().nullable().optional(),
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
      message: "Ma the BHYT la bat buoc khi nguoi kham co BHYT",
    });
  }
});

// issueSession: client muốn nhận luôn phiên đăng nhập người khám (web qua proxy cookie, mobile lưu token) để khỏi nhập OTP lần hai.
export const verifyAppointmentOtpSchema = z.object({
  otp: z.string().length(6, "OTP phai co 6 so").regex(/^[0-9]+$/, "OTP chi duoc chua so"),
  issueSession: z.boolean().optional(),
  deviceId: z.string().trim().min(1).max(128).optional(),
  deviceName: z.string().trim().min(1).max(128).optional(),
  platform: z.enum(["ios", "android", "web"]).optional(),
  appVersion: z.string().trim().min(1).max(40).optional(),
});

export const abandonPendingAppointmentSchema = z.object({
  holdReleaseToken: z.string().trim().min(32, "Quyen huy giu lich khong hop le"),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().min(2, "Ly do huy toi thieu 2 ky tu"),
});

export const rescheduleAppointmentSchema = z.object({
  timeSlotId: z.string().uuid("Khung gio khong hop le"),
  reason: z.string().trim().min(2, "Ly do doi lich toi thieu 2 ky tu"),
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
  patientName: z.string().trim().min(2, "Ho ten toi thieu 2 ky tu").optional(),
  patientEmail: z.string().trim().email("Email khong hop le").nullable().optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
  dateOfBirth: dateOnlySchema.nullable().optional(),
  cccd: z.string().trim().nullable().optional(),
  address: z.string().trim().nullable().optional(),
  hasBHYT: z.boolean().optional(),
  healthInsuranceCode: insuranceCodeField,
  registeredHospital: z.string().trim().nullable().optional(),
  allergies: z.string().trim().nullable().optional(),
  medicalHistory: z.string().trim().nullable().optional(),
  familyHistory: z.string().trim().nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.hasBHYT === true && !value.healthInsuranceCode?.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["healthInsuranceCode"],
      message: "Ma the BHYT la bat buoc khi nguoi kham co BHYT",
    });
  }
});
