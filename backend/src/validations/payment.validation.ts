import { z } from "zod";

const providers = ["VNPAY"] as const;

export const createPaymentTransactionSchema = z.object({
  provider: z
    .string("Vui lòng chọn nhà cung cấp thanh toán")
    .trim()
    .min(1, "Vui lòng chọn nhà cung cấp thanh toán")
    .refine(
      (value) => providers.includes(value as (typeof providers)[number]),
      {
        message:
          "Nhà cung cấp thanh toán không hợp lệ. Giá trị hợp lệ: VNPAY",
      },
    ),
});
