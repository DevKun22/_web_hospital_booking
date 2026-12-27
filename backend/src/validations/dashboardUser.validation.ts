import { z } from "zod";
import { personNameField, phoneField, staffPasswordField } from "./fields.js";


const dashboardRoleSchema = z.enum(["ADMIN", "STAFF", "DOCTOR", "PHARMACIST"]);

export const createDashboardUserSchema = z.object({
  fullName: personNameField,
  // Email là định danh đăng nhập và nơi nhận OTP; số điện thoại chỉ là thông tin liên hệ.
  email: z.string().trim().toLowerCase().email("Email không hợp lệ"),
  phone: phoneField.optional(),
  password: staffPasswordField,
  role: dashboardRoleSchema,
  avatar: z.string().trim().url("Đường dẫn ảnh đại diện không hợp lệ").optional(),
  avatarAssetId: z.string().uuid("Ảnh đại diện không hợp lệ").optional(),
  isActive: z.boolean().optional(),
});

export const updateDashboardUserSchema = z.object({
  fullName: personNameField.optional(),
  email: z.string().trim().toLowerCase().email("Email không hợp lệ").optional(),
  phone: phoneField.nullable().optional(),
  role: dashboardRoleSchema.optional(),
  avatar: z
    .string()
    .trim()
    .url("Đường dẫn ảnh đại diện không hợp lệ")
    .nullable()
    .optional(),
  avatarAssetId: z.string().uuid("Ảnh đại diện không hợp lệ").nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateDashboardUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const updateDashboardUserPasswordSchema = z.object({
  password: staffPasswordField,
});
