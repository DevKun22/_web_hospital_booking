import { z } from "zod";

// Quy tắc chung về thẻ BHYT. Hệ thống không kết nối cơ quan bảo hiểm nên lúc khai chỉ kiểm được hình thức mã;
// thẻ có dùng được hay không do quầy tiếp nhận đối chiếu với thẻ thật.

/** Bỏ khoảng trắng, dấu chấm, gạch nối và viết hoa, để cùng một thẻ luôn lưu giống nhau. */
export const normalizeInsuranceCode = (value: string) => value.replace(/[\s.-]/g, "").toUpperCase();

// 15 ký tự: 2 chữ đối tượng, 1 số mức hưởng (1 đến 5), 12 số. Thẻ mẫu mới ghi 10 số; số định danh cá nhân 12 số.
export const isInsuranceCode = (code: string) => /^(?:[A-Z]{2}[1-5]\d{12}|\d{10}|\d{12})$/.test(code);

export const INSURANCE_CODE_MESSAGE = "Mã thẻ BHYT gồm 2 chữ và 13 số (ví dụ DN4010123456789), hoặc 10 hay 12 số. Vui lòng xem lại trên thẻ.";

const COVERAGE_BY_DIGIT: Record<string, number> = { "1": 100, "2": 100, "3": 95, "4": 80, "5": 100 };

/** Mức hưởng ghi trong mã 15 ký tự; mã 10 hoặc 12 số không ghi mức hưởng nên trả null. */
export const coverageRateOf = (code: string | null | undefined) => {
  const normalized = normalizeInsuranceCode(code ?? "");
  return /^[A-Z]{2}[1-5]\d{12}$/.test(normalized) ? COVERAGE_BY_DIGIT[normalized[2]] : null;
};

/** Ô mã thẻ của mọi biểu mẫu: chuẩn hóa rồi kiểm hình thức; để trống thì giữ trống. */
export const insuranceCodeField = z
  .string()
  .max(50)
  .transform(normalizeInsuranceCode)
  .refine((code) => !code || isInsuranceCode(code), INSURANCE_CODE_MESSAGE)
  .nullable()
  .optional();

export type InsuranceStatus = "NONE" | "UNCHECKED" | "VERIFIED" | "REJECTED";

export const insuranceStatusOf = (
  info: { hasBHYT: boolean; insuranceCheckedAt: Date | null; insuranceRejectReason: string | null } | null | undefined,
): InsuranceStatus => {
  if (!info?.hasBHYT) return "NONE";
  if (!info.insuranceCheckedAt) return "UNCHECKED";
  return info.insuranceRejectReason ? "REJECTED" : "VERIFIED";
};

/** Các cột cần đọc để biết tình trạng thẻ. */
export const insuranceStatusSelect = { hasBHYT: true, insuranceCheckedAt: true, insuranceRejectReason: true } as const;

/** Đổi mã thẻ hoặc bỏ BHYT thì kết quả đối chiếu cũ không còn giá trị. */
export const CLEARED_INSURANCE_CHECK = {
  insuranceCheckedAt: null,
  insuranceCheckedByName: null,
  insuranceValidUntil: null,
  insuranceRejectReason: null,
};
