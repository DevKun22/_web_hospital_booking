import { z } from "zod";
import { LIMIT, optionalText, requiredText } from "./fields.js";

export const generateDoctorTimeSlotsSchema = z.object({
  doctorId: z.string().uuid("Bác sĩ không hợp lệ"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD"),
});

export const updateDoctorTimeSlotStatusSchema = z.object({
  status: z.enum(["AVAILABLE", "LOCKED", "CANCELLED"]),
  lockReason: optionalText("Lý do khóa", LIMIT.reason),
});

export const lockDoctorTimeSlotSchema = z.object({
  lockReason: requiredText("Lý do khóa", 2, LIMIT.reason),
});

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD");

export const generateRangeSchema = z.object({
  doctorId: z.string().uuid("Bác sĩ không hợp lệ"),
  from: dateOnly,
  to: dateOnly,
});

export const closeRangeSchema = z.object({
  doctorId: z.string().uuid("Bác sĩ không hợp lệ").optional(),
  from: dateOnly,
  to: dateOnly,
  reason: z.string().trim().min(2, "Vui lòng nhập lý do nghỉ").max(200, "Lý do tối đa 200 ký tự"),
});

export const reopenRangeSchema = z.object({
  doctorId: z.string().uuid("Bác sĩ không hợp lệ").optional(),
  from: dateOnly,
  to: dateOnly,
});
