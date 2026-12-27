import { z } from "zod";
import { LIMIT, moneyField, optionalText } from "./fields.js";
import { doctorProfileContentFields } from "./catalogContent.validation.js";

export const createDoctorProfileSchema = z.object({
  userId: z.string().uuid("Tài khoản không hợp lệ"),
  departmentId: z.string().uuid("Chuyên khoa không hợp lệ"),
  title: optionalText("Học hàm, học vị", LIMIT.short),
  ...doctorProfileContentFields,
  specialization: optionalText("Chuyên môn", LIMIT.title),
  experience: z.number().int().min(0, "Số năm kinh nghiệm không hợp lệ").max(70, "Số năm kinh nghiệm tối đa 70").optional(),
  consultationFee: moneyField("Phí khám").optional(),
  isAvailable: z.boolean().optional(),
});

export const updateDoctorProfileSchema = z.object({
  departmentId: z.string().uuid("Chuyên khoa không hợp lệ").optional(),
  title: optionalText("Học hàm, học vị", LIMIT.short),
  ...doctorProfileContentFields,
  specialization: optionalText("Chuyên môn", LIMIT.title),
  experience: z
    .number()
    .int()
    .min(0, "Số năm kinh nghiệm không hợp lệ").max(70, "Số năm kinh nghiệm tối đa 70")
    .nullable()
    .optional(),
  consultationFee: moneyField("Phí khám").optional(),
  isAvailable: z.boolean().optional(),
});

export const updateDoctorAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
});
