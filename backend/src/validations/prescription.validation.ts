import { z } from "zod";
import { LIMIT, MAX_ITEM_QUANTITY, optionalText, requiredText } from "./fields.js";

const prescriptionItemSchema = z.object({
  medicineId: z.string().uuid("Mã thuốc không hợp lệ").nullable().optional(),
  // Bác sĩ đánh dấu thuốc người khám tự mua ngoài (không trừ kho, không tính tiền), kể cả thuốc có trong danh mục kho.
  buyOutside: z.boolean().optional(),
  medicineName: requiredText("Tên thuốc", 2, LIMIT.title),
  dosage: optionalText("Liều dùng", LIMIT.short),
  frequency: optionalText("Cách dùng", LIMIT.title),
  duration: optionalText("Thời gian dùng", LIMIT.short),
  quantity: z
    .number()
    .int()
    .positive("Số lượng phải lớn hơn 0")
    .max(MAX_ITEM_QUANTITY, "Số lượng tối đa 1.000 cho mỗi dòng thuốc.")
    .nullable()
    .optional(),
  unit: optionalText("Đơn vị", 30),
  instruction: optionalText("Hướng dẫn thêm", LIMIT.reason),
  sortOrder: z.number().int().min(0).optional(),
});

export const createPrescriptionSchema = z.object({
  note: optionalText("Ghi chú đơn", LIMIT.note),
  items: z.array(prescriptionItemSchema).max(50, "Đơn thuốc tối đa 50 dòng").optional().default([]),
});

export const updatePrescriptionSchema = z.object({
  note: optionalText("Ghi chú đơn", LIMIT.note),
});

export const createPrescriptionItemSchema = prescriptionItemSchema;

// Bác sĩ đánh dấu dòng thuốc của đơn đã phát hành mà kho không cấp được.
export const resolvePrescriptionItemSchema = z.object({
  status: z.enum(["OUTSIDE", "OUT_OF_STOCK"]),
  note: z.string().trim().max(200).nullable().optional(),
});

export const updatePrescriptionItemSchema = prescriptionItemSchema.partial();
