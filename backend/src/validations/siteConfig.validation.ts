import { BANNER_DESTINATIONS } from "../services/banner.service.js";
import { LIST_PAGE_SIZE } from "../services/homePageConfig.service.js";
import { z } from "zod";

const optionalText = (max = 500) => z.string().trim().max(max).nullable().optional();
const publicHref = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(
    (value) =>
      (value.startsWith("/") && !value.startsWith("//")) ||
      /^https:\/\//i.test(value),
    "Đường dẫn phải là đường dẫn nội bộ hoặc URL HTTPS",
  );

export const updateSiteSettingsSchema = z.object({
  hospitalName: optionalText(120),
  logo: optionalText(1000),
  logoAssetId: z.string().uuid("Logo không hợp lệ").nullable().optional(),
  favicon: optionalText(1000),
  faviconAssetId: z.string().uuid("Biểu tượng trang không hợp lệ").nullable().optional(),
  hotline: optionalText(50),
  emergencyHotline: optionalText(50),
  email: optionalText(120),
  address: optionalText(500),
  workingHours: optionalText(500),
  mapUrl: optionalText(1000),
  socialLinks: z.record(z.string(), z.string().trim().max(1000)).optional(),
});

const homeSectionSchema = z.object({
  enabled: z.boolean().optional(),
  eyebrow: z.string().trim().max(120).optional(),
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(500).optional(),
  limit: z.number().int().min(1).max(12).optional(),
});

export const updateHomePageConfigSchema = z.object({
  listPageSize: z.number().int().min(LIST_PAGE_SIZE.min).max(LIST_PAGE_SIZE.max).optional(),
  announcement: z
    .object({
      enabled: z.boolean().optional(),
      label: z.string().trim().min(1).max(120).optional(),
      message: z.string().trim().min(1).max(500).optional(),
      ctaLabel: z.string().trim().min(1).max(80).optional(),
      ctaHref: publicHref.optional(),
      startAt: z.string().datetime().nullable().optional(),
      endAt: z.string().datetime().nullable().optional(),
    })
    .optional(),
  sections: z
    .object({
      serviceHub: z.object({ enabled: z.boolean().optional() }).optional(),
      departments: homeSectionSchema.optional(),
      doctors: homeSectionSchema.optional(),
      packages: homeSectionSchema.optional(),
      articles: homeSectionSchema.optional(),
    })
    .optional(),
});

// Mọi trường đều không có giá trị mặc định: PATCH chỉ đổi đúng trường được gửi lên.
export const updateBannerSchema = z.object({
  title: z.string("Vui lòng nhập tiêu đề").trim().min(1, "Vui lòng nhập tiêu đề").max(60, "Tiêu đề tối đa 60 chữ cái").optional(),
  subtitle: z.string().trim().max(120, "Mô tả tối đa 120 chữ cái").nullable().optional(),
  imageAssetId: z.string().uuid("Ảnh banner không hợp lệ").optional(),
  linkUrl: z.enum(BANNER_DESTINATIONS.map((item) => item.path), "Trang được mở không hợp lệ").nullable().optional(),
  isActive: z.boolean().optional(),
  startAt: z.string().datetime().nullable().optional(),
  endAt: z.string().datetime().nullable().optional(),
});

export const createBannerSchema = updateBannerSchema.required({ title: true, imageAssetId: true });

export const reorderBannersSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) });

export const createPublicFAQSchema = z.object({
  question: z.string("Vui lòng nhập câu hỏi").trim().min(1, "Vui lòng nhập câu hỏi").max(500),
  answer: z.string("Vui lòng nhập câu trả lời").trim().min(1, "Vui lòng nhập câu trả lời").max(3000),
  category: optionalText(120),
  keywords: z
    .array(z.string().trim().min(1).max(80))
    .max(20, "Tối đa 20 từ khóa")
    .optional(),
  order: z.number().int().min(0).default(0),
  showOnWeb: z.boolean().default(true),
  useInChatbot: z.boolean().default(true),
  isMedical: z.boolean().default(false),
  /** Câu trò chuyện đã dẫn tới việc soạn câu này. */
  logId: z.string().uuid().optional(),
});

// Không dùng .partial() trên schema có default để PATCH không ghi đè giá trị cũ.
export const updatePublicFAQSchema = z.object({
  question: createPublicFAQSchema.shape.question.optional(),
  answer: createPublicFAQSchema.shape.answer.optional(),
  category: optionalText(120),
  keywords: createPublicFAQSchema.shape.keywords,
  order: z.number().int().min(0).optional(),
  showOnWeb: z.boolean().optional(),
  useInChatbot: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isMedical: z.boolean().optional(),
  logId: z.string().uuid().optional(),
});

// Duyệt hoặc trả lại đúng bản người duyệt đã đọc: bản vừa được sửa tiếp thì từ chối.
export const approveFAQSchema = z.object({ submittedAt: z.string().datetime() });
export const returnFAQSchema = approveFAQSchema.extend({ reason: z.string().trim().min(1, "Vui lòng ghi lý do trả lại").max(500) });
export const restoreFAQSchema = z.object({ versionId: z.string().uuid() });
