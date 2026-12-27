import { HEALTH_CONSENT_VERSION } from "../services/appointment/appointment.shared.js";
import { AppError } from "./appError.js";

// Quy tắc chung cho hồ sơ bản thân và hồ sơ người thân: thẻ BHYT phải có mã, thông tin sức khỏe phải có đồng ý.

type InsuranceInput = { hasBHYT?: unknown; healthInsuranceCode?: unknown; registeredHospital?: unknown };
type InsuranceSaved = { hasBHYT: boolean; healthInsuranceCode: string | null } | null;

const textOf = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const optional = (value: unknown) => (value === undefined ? undefined : textOf(value) || null);

/** Phần thẻ BHYT cần ghi. Có thẻ thì phải có mã; "không dùng nữa" thì xóa cả mã và nơi đăng ký. */
export const insuranceDataOf = (input: InsuranceInput, saved: InsuranceSaved) => {
  if (input.hasBHYT === false) return { hasBHYT: false, healthInsuranceCode: null, registeredHospital: null };
  const code = optional(input.healthInsuranceCode);
  const hospital = optional(input.registeredHospital);
  if (code) return { hasBHYT: true, healthInsuranceCode: code, registeredHospital: hospital };

  const usesCard = input.hasBHYT === true || (code === null && Boolean(saved?.hasBHYT));
  const keepsSavedCode = code === undefined && Boolean(saved?.healthInsuranceCode?.trim());
  if (usesCard && !keepsSavedCode) {
    throw new AppError("Vui lòng nhập mã thẻ BHYT.", 400, "INSURANCE_CODE_REQUIRED");
  }
  return { hasBHYT: input.hasBHYT as boolean | undefined, healthInsuranceCode: code, registeredHospital: hospital };
};

const HEALTH_FIELDS = ["allergies", "medicalHistory", "familyHistory"] as const;
type HealthField = (typeof HEALTH_FIELDS)[number];

/**
 * Nội dung sức khỏe MỚI hoặc THAY ĐỔI chỉ được lưu khi có đồng ý. Giữ nguyên, xóa nội dung, hoặc đã đồng ý đúng phiên bản
 * hiện hành thì không hỏi lại. Trả `true` khi lần lưu này cần ghi nhận đồng ý mới.
 */
export const assertHealthConsent = (
  input: Partial<Record<HealthField, unknown>> & { healthConsent?: unknown },
  saved: (Partial<Record<HealthField, string | null>> & { consentedVersion?: string | null }) | null,
) => {
  const sent = HEALTH_FIELDS.filter((field) => textOf(input[field]) !== "");
  const changed = sent.some((field) => textOf(input[field]) !== textOf(saved?.[field]));
  if (changed && input.healthConsent !== true && saved?.consentedVersion !== HEALTH_CONSENT_VERSION) {
    throw new AppError(
      "Cần đồng ý cho phép cơ sở khám lưu thông tin sức khỏe trước khi cập nhật hồ sơ",
      400,
      "HEALTH_CONSENT_REQUIRED",
    );
  }
  return sent.length > 0 && input.healthConsent === true;
};
