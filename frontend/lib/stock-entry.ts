// Quy tắc của hai việc tay ở kho: nhập thuốc và đếm lại kho.

/** Trùng mốc cảnh báo của máy chủ (EXPIRY_WARNING_DAYS). */
const EXPIRY_WARNING_DAYS = 60;

export const isWhole = (value: string) => value.trim() !== "" && Number.isInteger(Number(value));

/** Trùng quy tắc sắp hết của máy chủ (isLowStock): bằng đúng mức nhắc vẫn là sắp hết. */
export const isLow = (medicine: { sellableQuantity: number; minStock: number }) => medicine.sellableQuantity <= medicine.minStock;

/** Lời giải thích vì sao thuốc bị đánh dấu; trống nghĩa là còn đủ. */
export const stockNote = (medicine: { sellableQuantity: number; minStock: number; unit: string }) =>
  medicine.sellableQuantity <= 0 ? "Đã hết, không còn để cấp." : isLow(medicine) ? `Sắp hết: còn ${medicine.sellableQuantity} ${medicine.unit}, mức nhắc là ${medicine.minStock} ${medicine.unit}.` : "";

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Điều còn thiếu, lời nhắc hạn dùng và tồn sau khi nhập. */
export function receiptCheck({ quantity, batch, expiry, stock, today }: { quantity: string; batch: string; expiry: string; stock: number; today: string }) {
  const valid = isWhole(quantity) && Number(quantity) > 0;
  const days = expiry ? daysBetween(today, expiry) : null;
  const block = !valid
    ? "Nhập số lượng lớn hơn 0"
    : Boolean(batch.trim()) !== Boolean(expiry)
      ? "Cần khai cả số lô và hạn dùng, hoặc bỏ trống cả hai"
      : days !== null && days < 0
        ? "Lô này đã hết hạn, không nhập kho được"
        : "";
  const warning = days !== null && days >= 0 && days <= EXPIRY_WARNING_DAYS ? `Lô này còn ${days} ngày là hết hạn. Kiểm tra lại ngày trên vỏ hộp trước khi nhập.` : "";
  return { block, warning, after: valid ? stock + Number(quantity) : null };
}

/** Giá bán và mức nhắc: để trống được tính là 0. */
export const priceCheck = (price: string, minStock: string) =>
  [price, minStock].every((value) => !value.trim() || (isWhole(value) && Number(value) >= 0)) ? "" : "Giá bán và mức nhắc phải là số nguyên từ 0 trở lên";

type CountBatches = { items: { id: string; batchNumber: string; expiryDate: string; quantity: number }[]; summary: { unbatchedQuantity: number } };

/** Các lô đếm được; phần chưa gắn lô chỉ hiện khi còn hàng hoặc khi thuốc chưa có lô nào. */
export function countOptions(batches?: CountBatches) {
  if (!batches) return [];
  const lots = batches.items.map((item) => ({ id: item.id, quantity: item.quantity, label: `Lô ${item.batchNumber}, hạn ${item.expiryDate.split("-").reverse().join("/")}` }));
  const loose = batches.summary.unbatchedQuantity;
  return loose > 0 || !lots.length ? [...lots, { id: "", quantity: loose, label: "Phần chưa gắn lô" }] : lots;
}

/** Phần chênh giữa số đếm được và số hệ thống đang ghi. */
export function countCheck(counted: string, system?: number) {
  if (system === undefined) return { delta: 0, block: "Đang tải lô thuốc" };
  if (!isWhole(counted) || Number(counted) < 0) return { delta: 0, block: "Nhập số đếm được, từ 0 trở lên" };
  const delta = Number(counted) - system;
  return { delta, block: delta ? "" : "Số đếm khớp với hệ thống, không cần lưu" };
}
