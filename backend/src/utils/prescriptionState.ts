// Một bộ trạng thái đơn thuốc nhìn từ phía người khám, dùng chung cho web, app và Kun.

export type PrescriptionBilling = { collected: number; unpaid: number; unpaidAtCounter: number; refundPending: number; refunded: number; documents: string[] };

export type PrescriptionState = "UNPAID" | "PREPARING" | "WAITING" | "CONTACT" | "DISPENSED" | "SELF_BUY" | "OUT_OF_STOCK" | "CANCELLED";
export type StateTone = "TODO" | "DONE" | "NEUTRAL" | "CANCELLED";

/** `short`: dùng khi đếm nhiều đơn trên một dòng. */
export const PRESCRIPTION_STATES: Record<PrescriptionState, { label: string; short: string; tone: StateTone }> = {
  UNPAID: { label: "Chờ thanh toán", short: "chờ thanh toán", tone: "TODO" },
  PREPARING: { label: "Đang lập hóa đơn", short: "đang lập hóa đơn", tone: "NEUTRAL" },
  WAITING: { label: "Chờ nhận tại quầy thuốc", short: "chờ nhận", tone: "TODO" },
  CONTACT: { label: "Liên hệ quầy thuốc", short: "cần liên hệ quầy", tone: "TODO" },
  DISPENSED: { label: "Đã nhận", short: "đã nhận", tone: "DONE" },
  SELF_BUY: { label: "Bạn tự mua", short: "tự mua", tone: "NEUTRAL" },
  OUT_OF_STOCK: { label: "Hết thuốc, mua bên ngoài", short: "mua bên ngoài", tone: "NEUTRAL" },
  CANCELLED: { label: "Bác sĩ đã hủy, không dùng", short: "đã hủy", tone: "CANCELLED" },
};

export const formatVnd = (value: number) => `${value.toLocaleString("vi-VN")} đ`;
export const NO_BILLING: PrescriptionBilling = { collected: 0, unpaid: 0, unpaidAtCounter: 0, refundPending: 0, refunded: 0, documents: [] };

type Coverage = { covered: boolean; invoiceStatus: string | null };

/** `coverage` chỉ cần cho đơn còn thuốc chờ cấp: dùng đúng điều kiện mà quầy thuốc kiểm tra trước khi cấp. */
export const prescriptionStateOf = (
  prescription: { status: string; dispenseStatus: string; items: { fulfillmentStatus: string }[] },
  billing: PrescriptionBilling,
  coverage: Coverage | null,
): PrescriptionState => {
  if (prescription.status === "CANCELLED") return "CANCELLED";
  const outside = prescription.items.filter((item) => item.fulfillmentStatus === "OUTSIDE" || item.fulfillmentStatus === "OUT_OF_STOCK");
  if (prescription.items.length && outside.length === prescription.items.length) {
    return outside.some((item) => item.fulfillmentStatus === "OUT_OF_STOCK") ? "OUT_OF_STOCK" : "SELF_BUY";
  }
  if (prescription.dispenseStatus === "DISPENSED") return "DISPENSED";
  if (coverage?.covered) return "WAITING";
  if (billing.unpaid > 0 || coverage?.invoiceStatus === "UNPAID") return "UNPAID";
  return coverage?.invoiceStatus ? "CONTACT" : "PREPARING";
};

/** Tiền của đơn, nói một dòng: còn phải trả, đã trả, chờ hoàn hay đã hoàn. */
export const prescriptionNoteOf = (state: PrescriptionState, billing: PrescriptionBilling, invoiceStatus: string | null) => {
  const paid = billing.collected - billing.refundPending;
  const parts = [
    billing.unpaid > 0 && state !== "CANCELLED" ? `Cần trả ${formatVnd(billing.unpaid)}${billing.unpaidAtCounter === billing.unpaid ? " tại quầy" : ""}` : "",
    paid > 0 ? `Đã trả ${formatVnd(paid)}` : "",
    billing.refundPending > 0 ? `Chờ hoàn ${formatVnd(billing.refundPending)}` : "",
    billing.refunded > 0 ? `Đã hoàn ${formatVnd(billing.refunded)}` : "",
  ].filter(Boolean);
  if (parts.length) return parts.join(" · ");
  if (state === "SELF_BUY" || state === "OUT_OF_STOCK") return "Không tính vào hóa đơn";
  if (state === "CONTACT" && invoiceStatus === "REFUNDED") return "Hóa đơn lần khám này đã hoàn tiền";
  return null;
};
