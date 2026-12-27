import { z } from "zod";
import { LIMIT, moneyField, optionalText, requiredText } from "./fields.js";
import { faqSchema, stringListSchema } from "./catalogContent.validation.js";

const packageItemSchema = z.object({
  name: requiredText("Tên hạng mục", 2, LIMIT.title),
  description: optionalText("Mô tả", LIMIT.description),
  price: moneyField("Giá hạng mục").optional(),
  included: z.boolean().optional(),
  order: z.number().int().min(0, "Thứ tự không hợp lệ").optional(),
});

export const createPackageSchema = z.object({
  name: requiredText("Tên gói khám", 2, LIMIT.title),
  slug: z.string().trim().min(2, "Đường dẫn cần ít nhất 2 ký tự").optional(),
  description: optionalText("Mô tả", LIMIT.description),
  departmentId: z
    .string()
    .uuid("Chuyên khoa không hợp lệ")
    .nullable()
    .optional(),
  basePrice: moneyField("Giá gói"),
  serviceFee: moneyField("Phí dịch vụ").optional(),
  summary: optionalText("Tóm tắt", LIMIT.reason),
  note: optionalText("Lưu ý", LIMIT.note),
  audience: stringListSchema.optional(),
  resultTime: z.string().trim().max(200).nullable().optional(),
  faq: faqSchema.optional(),
  image: z.string().trim().url("Đường dẫn ảnh không hợp lệ").nullable().optional(),
  imageAssetId: z.string().uuid("Ảnh không hợp lệ").optional(),
  isPopular: z.boolean().optional(),
  isBHYTSupport: z.boolean().optional(),
  isActive: z.boolean().optional(),
  items: z.array(packageItemSchema).max(100, "Tối đa 100 hạng mục").optional(),
});

export const updatePackageSchema = z.object({
  name: requiredText("Tên gói khám", 2, LIMIT.title).optional(),
  slug: z
    .string()
    .trim()
    .min(2, "Đường dẫn cần ít nhất 2 ký tự")
    .nullable()
    .optional(),
  description: optionalText("Mô tả", LIMIT.description),
  departmentId: z
    .string()
    .uuid("Chuyên khoa không hợp lệ")
    .nullable()
    .optional(),
  basePrice: moneyField("Giá gói").optional(),
  serviceFee: moneyField("Phí dịch vụ").optional(),
  summary: optionalText("Tóm tắt", LIMIT.reason),
  note: optionalText("Lưu ý", LIMIT.note),
  audience: stringListSchema.optional(),
  resultTime: z.string().trim().max(200).nullable().optional(),
  faq: faqSchema.optional(),
  image: z.string().trim().url("Đường dẫn ảnh không hợp lệ").nullable().optional(),
  imageAssetId: z.string().uuid("Ảnh không hợp lệ").nullable().optional(),
  isPopular: z.boolean().optional(),
  isBHYTSupport: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const createPackageItemSchema = packageItemSchema;

export const updatePackageItemSchema = packageItemSchema.partial();
