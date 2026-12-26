// Mã khám (mã lịch) dùng ở mọi quầy. Thẻ nào còn việc phải tới quầy thì mới hiện nút mã.

export type VisitCounter = "reception" | "cashier" | "pharmacy";

export const visitCounterText: Record<VisitCounter, { button: string; hint: string }> = {
  reception: { button: "Mã QR", hint: "Đưa mã này ở quầy tiếp nhận" },
  cashier: { button: "Trả tại quầy", hint: "Đưa mã này ở quầy thu ngân" },
  pharmacy: { button: "Mã nhận thuốc", hint: "Đưa mã này ở quầy thuốc" },
};

/** Lịch còn chờ tới khám. `overdue` do nơi gọi tính theo mốc của máy chủ. */
export const appointmentNeedsCode = (status: string, overdue: boolean) => !overdue && (status === "PENDING_CONFIRM" || status === "CONFIRMED");

/** Hóa đơn còn khoản phải trả, kể cả tiền thuốc bổ sung. */
export const invoiceNeedsCode = (invoice: { status: string; supplementDue?: number | null }) => invoice.status === "UNPAID" || (invoice.supplementDue ?? 0) > 0;

/** Đơn đã trả tiền, đang chờ tới nhận. Đơn chưa trả thì mời thanh toán trước. */
export const prescriptionNeedsCode = (state: string) => state === "WAITING";
