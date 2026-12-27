import { MAX_ITEM_QUANTITY } from "./person-fields";

// Cách dùng thuốc trong đơn: gợi ý nhanh, tự tính số lượng, câu hướng dẫn xem trước và kiểm tra từng ô.
// Dữ liệu gửi máy chủ vẫn là các chuỗi cũ (liều dùng "1 viên", tần suất "2 lần/ngày", thời gian "7 ngày") nên không đổi cơ sở dữ liệu.
// Gợi ý chỉ mang tính tham khảo chung; liều và thời gian do bác sĩ quyết định.

export const FREQUENCY_PRESETS = [
  { id: "1", label: "1 lần/ngày", perDay: 1 },
  { id: "2", label: "2 lần/ngày", perDay: 2 },
  { id: "3", label: "3 lần/ngày", perDay: 3 },
  { id: "4", label: "4 lần/ngày", perDay: 4 },
  { id: "q8", label: "Mỗi 8 giờ", perDay: 3 },
  { id: "q12", label: "Mỗi 12 giờ", perDay: 2 },
  { id: "prn", label: "Khi cần", perDay: 0 },
] as const;

export const CUSTOM_FREQUENCY = "custom";
export const DOSE_SUGGESTIONS = ["0,5", "1", "2"];
export const DAY_SUGGESTIONS = ["3", "5", "7", "10", "14"];

export type DosingForm = {
  dose: string;
  // Đơn vị của liều mỗi lần.
  unit: string;
  // Đơn vị kho cấp (gói, chai...); rỗng với thuốc ngoài danh mục. Khác đơn vị liều thì không tự nhân ra số lượng được.
  stockUnit: string;
  freqId: string; // id gợi ý, "custom" hoặc "" (chưa chọn)
  customFreq: string;
  customPerDay: string;
  days: string;
  // Giá trị cũ không đọc được thành số (đơn kê trước đây): giữ nguyên cho đến khi bác sĩ nhập lại.
  doseRaw: string;
  daysRaw: string;
};

export const emptyDosing: DosingForm = { dose: "", unit: "", stockUnit: "", freqId: "", customFreq: "", customPerDay: "", days: "", doseRaw: "", daysRaw: "" };

export const parseNumber = (text: string) => {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() !== "" && Number.isFinite(value) ? value : NaN;
};
export const formatNumber = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");

const presetByLabel = (text: string) => FREQUENCY_PRESETS.find((item) => item.label.toLowerCase() === text.trim().toLowerCase());
const presetById = (id: string) => FREQUENCY_PRESETS.find((item) => item.id === id);

const sameUnit = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Liều ghi theo đơn vị khác với đơn vị kho cấp, ví dụ liều 10 ml của thuốc cấp theo chai. */
export const unitsDiffer = (form: DosingForm) => Boolean(form.stockUnit && form.unit.trim()) && !sameUnit(form.unit, form.stockUnit);

/** Đọc lại các chuỗi đã lưu của một dòng thuốc thành biểu mẫu. */
export function parseDosing(saved: { dosage: string | null; frequency: string | null; duration: string | null; unit: string | null; medicineId?: string | null }): DosingForm {
  const stockUnit = saved.medicineId ? saved.unit || "" : "";
  const form: DosingForm = { ...emptyDosing, unit: saved.unit || "", stockUnit };
  const dosage = (saved.dosage || "").trim();
  const doseMatch = dosage.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  const doseUnit = doseMatch?.[2] ?? "";
  if (doseMatch && (!doseUnit || sameUnit(doseUnit, saved.unit || ""))) form.dose = doseMatch[1].replace(".", ",");
  else if (doseMatch && stockUnit && /^\D{1,20}$/.test(doseUnit)) {
    form.dose = doseMatch[1].replace(".", ",");
    form.unit = doseUnit;
  } else form.doseRaw = dosage;
  const frequency = (saved.frequency || "").trim();
  const preset = presetByLabel(frequency);
  if (preset) form.freqId = preset.id;
  else if (frequency) {
    form.freqId = CUSTOM_FREQUENCY;
    form.customFreq = frequency;
  }
  const duration = (saved.duration || "").trim();
  const daysMatch = duration.match(/^(\d+)\s*ngày$/i);
  if (daysMatch) form.days = daysMatch[1];
  else form.daysRaw = duration;
  return form;
}

export const perDayOf = (form: DosingForm) => {
  if (form.freqId === CUSTOM_FREQUENCY) return parseNumber(form.customPerDay);
  return presetById(form.freqId)?.perDay ?? NaN;
};

/** Số lượng cần cấp = liều mỗi lần × số lần mỗi ngày × số ngày, làm tròn lên. null khi chưa đủ dữ kiện, "khi cần" hoặc hai đơn vị khác nhau. */
export function autoQuantity(form: DosingForm): number | null {
  if (unitsDiffer(form)) return null;
  const dose = parseNumber(form.dose);
  const days = parseNumber(form.days);
  const perDay = perDayOf(form);
  if (!(perDay > 0) || !(days >= 1)) return null;
  // Ghi tay: ô số là tổng số đơn vị dùng mỗi ngày (đã gồm liều từng lần), nên không nhân thêm liều.
  if (form.freqId === CUSTOM_FREQUENCY) return Math.ceil(perDay * days - 1e-9);
  if (!(dose > 0)) return null;
  return Math.ceil(dose * perDay * days - 1e-9);
}

export function buildDosagePayload(form: DosingForm) {
  const dose = parseNumber(form.dose);
  if (dose > 0) return `${formatNumber(dose)}${form.unit.trim() ? ` ${form.unit.trim()}` : ""}`;
  return form.doseRaw.trim() || null;
}
export function buildFrequencyPayload(form: DosingForm) {
  if (form.freqId === CUSTOM_FREQUENCY) return form.customFreq.trim() || null;
  return presetById(form.freqId)?.label ?? null;
}
export function buildDurationPayload(form: DosingForm) {
  const days = parseNumber(form.days);
  if (days >= 1) return `${Math.round(days)} ngày`;
  return form.daysRaw.trim() || null;
}

/** Câu người khám sẽ thấy, ví dụ "Mỗi lần 1 viên, 2 lần/ngày, trong 7 ngày." */
export function buildPreview(form: DosingForm, extra: string) {
  const dose = parseNumber(form.dose);
  const parts: string[] = [];
  parts.push(dose > 0 ? `mỗi lần ${formatNumber(dose)}${form.unit.trim() ? ` ${form.unit.trim()}` : ""}` : form.doseRaw.trim() ? form.doseRaw.trim().toLowerCase() : "");
  const frequency = buildFrequencyPayload(form);
  if (frequency) parts.push(frequency.toLowerCase());
  const duration = buildDurationPayload(form);
  if (duration) parts.push(`trong ${duration}`);
  const sentence = parts.filter(Boolean).join(", ");
  const text = sentence ? `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.` : "";
  return [text, extra.trim()].filter(Boolean).join(" ");
}

export type DosingErrors = { dose?: string; days?: string; frequency?: string; quantity?: string; quantityWarning?: string };

export function validateDosing(form: DosingForm, options: { quantity: string; buyOutside: boolean }): DosingErrors {
  const errors: DosingErrors = {};
  const dose = parseNumber(form.dose);
  if (!(dose > 0) && !form.doseRaw.trim()) errors.dose = "Nhập liều mỗi lần, lớn hơn 0.";
  const days = parseNumber(form.days);
  const prn = form.freqId === "prn";
  if (!(days >= 1) && !form.daysRaw.trim() && !prn) errors.days = "Nhập số ngày dùng, từ 1 trở lên.";
  if (!form.freqId) errors.frequency = "Chọn một gợi ý hoặc ghi tay cách dùng.";
  else if (form.freqId === CUSTOM_FREQUENCY) {
    if (!form.customFreq.trim()) errors.frequency = "Ghi cách dùng, ví dụ: sáng 1 viên, tối 2 viên.";
    else if (!(parseNumber(form.customPerDay) > 0)) errors.frequency = "Nhập tổng số lượng dùng mỗi ngày để tính số lượng cấp.";
  }
  const quantity = parseNumber(options.quantity);
  if (!options.buyOutside && !(quantity >= 1)) errors.quantity = "Thuốc lấy từ kho cần có số lượng để phát hành đơn.";
  if (quantity > MAX_ITEM_QUANTITY) errors.quantity = "Số lượng tối đa 1.000 cho mỗi dòng thuốc.";
  const auto = autoQuantity(form);
  if (quantity >= 1 && auto !== null && quantity < auto) errors.quantityWarning = `Số lượng ít hơn lượng cần dùng (${auto}). Kiểm tra lại nếu chưa cố ý.`;
  if (unitsDiffer(form)) errors.quantityWarning = `Kho cấp thuốc này theo ${form.stockUnit}, liều đang ghi theo ${form.unit.trim()}. Kiểm tra đơn vị liều và tự nhập số ${form.stockUnit} cần cấp.`;
  return errors;
}
