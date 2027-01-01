import { z } from "zod";

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Thời gian phải có dạng HH:mm");

export const slotCapacityField = z
  .number("Số người mỗi khung phải là số")
  .int("Số người mỗi khung phải là số nguyên")
  .min(1, "Mỗi khung nhận ít nhất 1 người")
  .max(20, "Mỗi khung nhận tối đa 20 người");

export const createDoctorScheduleSchema = z.object({
  doctorId: z.string().uuid("Bác sĩ không hợp lệ"),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: timeSchema,
  endTime: timeSchema,
  slotDuration: z.number().int().min(5).max(240).optional(),
  slotCapacity: slotCapacityField.optional(),
  isActive: z.boolean().optional(),
  facilityId: z.string().uuid("Cơ sở không hợp lệ").nullable().optional(),
});

export const updateDoctorScheduleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6).optional(),
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
  slotDuration: z.number().int().min(5).max(240).optional(),
  slotCapacity: slotCapacityField.optional(),
  isActive: z.boolean().optional(),
  facilityId: z.string().uuid("Cơ sở không hợp lệ").nullable().optional(),
});
