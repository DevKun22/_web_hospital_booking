import { z } from "zod";

export const dashboardLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
});

export const dashboardVerifyOtpSchema = z.object({
  challengeId: z.string().uuid("Phiên xác thực không hợp lệ"),
  otp: z
    .string()
    .length(6, "Mã OTP gồm đúng 6 số")
    .regex(/^[0-9]+$/, "Mã OTP chỉ gồm chữ số"),
});

// Thông tin thiết bị của ứng dụng di động, ghi vào phiên để quản trị nhận ra và thu hồi đúng thiết bị.
const mobileDeviceFields = {
  deviceId: z.string().trim().min(8).max(128).optional(),
  deviceName: z.string().trim().max(120).optional(),
  platform: z.string().trim().max(20).optional(),
  appVersion: z.string().trim().max(32).optional(),
};

export const dashboardMobileVerifyOtpSchema = dashboardVerifyOtpSchema.extend(mobileDeviceFields);

export const dashboardMobileRefreshSchema = z.object({
  refreshToken: z.string().trim().min(20).max(512),
  ...mobileDeviceFields,
});

export const dashboardMobileLogoutSchema = z.object({
  refreshToken: z.string().trim().min(20).max(512),
});

// Đăng ký thiết bị nhận push của phiên bác sĩ trên app (cùng dạng với phiên người khám).
export const dashboardPushTokenSchema = z.object({
  pushToken: z.string().trim().min(20).max(4096),
  platform: z.enum(["android", "ios"]),
  appVersion: z.string().trim().min(1).max(40).optional(),
});

const newPassword = z.string().min(8, "Mật khẩu mới tối thiểu 8 ký tự").max(72, "Mật khẩu mới tối đa 72 ký tự");

export const dashboardChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
  newPassword,
});

export const passwordResetRequestSchema = z.object({ email: dashboardLoginSchema.shape.email });
export const passwordResetVerifySchema = z.object({ email: dashboardLoginSchema.shape.email, otp: dashboardVerifyOtpSchema.shape.otp });
export const passwordResetCompleteSchema = z.object({ resetToken: z.string().min(20).max(1024), newPassword });
