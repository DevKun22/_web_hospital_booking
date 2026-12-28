import { z } from "zod";

const manualPaymentMethods = [
  "CASH",
  "CARD",
  "BANK_TRANSFER",
  "OTHER",
] as const;
const insuranceRouteTypes = [
  "RIGHT_ROUTE",
  "WRONG_ROUTE",
  "REFERRAL",
  "EMERGENCY",
  "SERVICE",
] as const;

const invoiceInsuranceFields = {
  bhytDiscount: z
    .number()
    .int()
    .min(0, "Giảm trừ BHYT không được âm")
    .optional(),
  insuranceEligibleAmount: z
    .number()
    .int()
    .min(0, "Số tiền đủ điều kiện BHYT không được âm")
    .optional(),
  insuranceCoverageRate: z
    .number()
    .int()
    .min(0, "Tỷ lệ hưởng BHYT không được âm")
    .max(100, "Tỷ lệ hưởng BHYT tối đa 100")
    .optional(),
  insuranceRouteType: z.enum(insuranceRouteTypes).nullable().optional(),
  insuranceNote: z
    .string()
    .trim()
    .max(500, "Ghi chú BHYT tối đa 500 ký tự")
    .nullable()
    .optional(),
};

export const createInvoiceSchema = z.object({
  ...invoiceInsuranceFields,
});

export const updateInvoiceSchema = z.object({
  ...invoiceInsuranceFields,
});

export const payInvoiceSchema = z.object({
  paymentMethod: z
    .string("Vui lòng chọn phương thức thanh toán")
    .trim()
    .min(1, "Vui lòng chọn phương thức thanh toán")
    .refine(
      (value) =>
        manualPaymentMethods.includes(
          value as (typeof manualPaymentMethods)[number],
        ),
      {
        message:
          "Phương thức thanh toán không hợp lệ. Thu tại quầy nhận tiền mặt, thẻ, chuyển khoản hoặc cách khác; VNPAY do người khám tự thanh toán.",
      },
    ),
  paymentReference: z
    .string()
    .trim()
    .max(100, "Mã tham chiếu tối đa 100 ký tự")
    .nullable()
    .optional(),
});

export const refundInvoiceSchema = z.object({
  refundReason: z
    .string("Vui lòng nhập lý do hoàn tiền")
    .trim()
    .min(5, "Lý do hoàn tiền cần ít nhất 5 ký tự")
    .max(500, "Lý do hoàn tiền tối đa 500 ký tự"),
  refundReference: z
    .string()
    .trim()
    .max(100, "Mã tham chiếu hoàn tiền tối đa 100 ký tự")
    .nullable()
    .optional(),
});

// Ghi nhận đã hoàn tiền thuốc một phần. Mã tham chiếu bắt buộc với hóa đơn thanh toán bằng VNPAY (kiểm ở dịch vụ).
export const refundMedicineSchema = z.object({
  refundReference: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

export const offsetMedicineRefundSchema = z.object({
  expectedCollect: z.number().int().min(0),
});

// Hoàn riêng khoản trả thừa: luôn cần chứng từ, vì hóa đơn không đổi trạng thái để đối chiếu.
export const refundSurplusSchema = z.object({
  method: z.enum(["VNPAY", "CASH"], "Vui lòng chọn cách trả lại tiền"),
  reference: z
    .string("Vui lòng nhập mã hoàn tiền hoặc số phiếu chi")
    .trim()
    .min(3, "Mã hoàn tiền cần ít nhất 3 ký tự")
    .max(100, "Mã hoàn tiền tối đa 100 ký tự"),
});

export const refundInvoiceViaVnpaySchema = z.object({
  refundReason: refundInvoiceSchema.shape.refundReason,
});
