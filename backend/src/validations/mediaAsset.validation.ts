import { z } from "zod";

export const cleanupUnusedMediaAssetsSchema = z.object({
  olderThanHours: z
    .number()
    .int()
    .min(1, "Thời gian chờ dọn tệp từ 1 giờ trở lên")
    .max(24 * 30, "Thời gian chờ dọn tệp tối đa 30 ngày")
    .default(24),
  limit: z
    .number()
    .int()
    .min(1, "Số mục mỗi lần từ 1 trở lên")
    .max(100, "Số mục mỗi lần tối đa 100")
    .default(50),
});
