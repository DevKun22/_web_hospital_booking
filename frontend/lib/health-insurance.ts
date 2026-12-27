// Kiểm hình thức mã thẻ BHYT ngay lúc gõ, cùng quy tắc với máy chủ (backend/src/utils/healthInsurance.ts).
// Đúng hình thức chưa có nghĩa là thẻ dùng được: quầy tiếp nhận mới đối chiếu thẻ thật.

export type InsuranceStatus = "NONE" | "UNCHECKED" | "VERIFIED" | "REJECTED";

export const normalizeInsuranceCode = (value: string) => value.replace(/[\s.-]/g, "").toUpperCase();

export const isInsuranceCode = (value: string) => /^(?:[A-Z]{2}[1-5]\d{12}|\d{10}|\d{12})$/.test(normalizeInsuranceCode(value));

export const INSURANCE_CODE_MESSAGE = "Mã thẻ BHYT gồm 2 chữ và 13 số (ví dụ DN4010123456789), hoặc 10 hay 12 số. Vui lòng xem lại trên thẻ.";

/** Lỗi của ô mã thẻ; chuỗi rỗng là hợp lệ. */
export const insuranceCodeError = (value: string) => {
  if (!value.trim()) return "Nhập mã thẻ BHYT hoặc bỏ chọn có bảo hiểm.";
  return isInsuranceCode(value) ? "" : INSURANCE_CODE_MESSAGE;
};

/** Câu người khám đọc về thẻ của mình, giống trên app. */
export const patientInsuranceText = (status: InsuranceStatus | undefined, rejectReason?: string | null) => {
  if (status === "VERIFIED") return "Đã đối chiếu thẻ, được áp dụng";
  if (status === "REJECTED") return `Không áp dụng: ${rejectReason || "xem lại tại quầy"}`;
  return "Đã khai, mang thẻ hoặc mở VssID để quầy đối chiếu";
};
