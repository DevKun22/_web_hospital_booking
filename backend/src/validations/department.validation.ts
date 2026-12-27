import { z } from "zod";
import { LIMIT, optionalText, requiredText } from "./fields.js";
import { sectionsSchema } from "./catalogContent.validation.js";

export const createDepartmentSchema = z.object({
  name: requiredText("Tên chuyên khoa", 2, LIMIT.title),
  slug: z.string().trim().min(2, "Đường dẫn cần ít nhất 2 ký tự").optional(),
  description: optionalText("Mô tả", LIMIT.description),
  sections: sectionsSchema.optional(),
  contentReviewerName: z.string().trim().max(160).nullable().optional(),
  image: z
    .string()
    .trim()
    .url("Đường dẫn ảnh không hợp lệ")
    .nullable()
    .optional(),
  imageAssetId: z.string().uuid("Ảnh không hợp lệ").optional(),
  symptomKeywords: z.array(z.string().trim().min(2).max(80)).max(100).optional(),
  triageDescription: z.string().trim().max(500).nullable().optional(),
  isTriageFallback: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const updateDepartmentSchema = z.object({
  name: requiredText("Tên chuyên khoa", 2, LIMIT.title)
    .optional(),
  slug: z
    .string()
    .trim()
    .min(2, "Đường dẫn cần ít nhất 2 ký tự")
    .nullable()
    .optional(),
  description: optionalText("Mô tả", LIMIT.description),
  sections: sectionsSchema.optional(),
  contentReviewerName: z.string().trim().max(160).nullable().optional(),
  image: z
    .string()
    .trim()
    .url("Đường dẫn ảnh không hợp lệ")
    .nullable()
    .optional(),
  imageAssetId: z.string().uuid("Ảnh không hợp lệ").nullable().optional(),
  symptomKeywords: z.array(z.string().trim().min(2).max(80)).max(100).optional(),
  triageDescription: z.string().trim().max(500).nullable().optional(),
  isTriageFallback: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
