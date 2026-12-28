import { ApiError, apiRequest } from "@/lib/api";
import type { Invoice } from "@/lib/types";

/**
 * Gửi yêu cầu hoàn qua VNPay. VNPay không trả lời thì máy chủ vẫn giữ yêu cầu để không gửi lần hai, nên đọc lại hóa đơn cho
 * màn hình chuyển sang trạng thái chờ thay vì báo lỗi và mời thử lại.
 */
export async function requestVnpayRefund(invoiceId: string, path: string, body?: object): Promise<{ invoice: Invoice; message: string }> {
  const base = `/dashboard/invoices/${invoiceId}`;
  try {
    return { invoice: await apiRequest<Invoice>(`${base}${path}`, { method: "POST", body }), message: "VNPay đang xử lý. Khi cổng VNPay báo hoàn xong, bấm Ghi kết quả hoàn." };
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "VNPAY_REFUND_UNVERIFIED") throw error;
    return { invoice: await apiRequest<Invoice>(base), message: "VNPay chưa trả lời, chưa rõ đã hoàn hay chưa. Yêu cầu được giữ lại để không hoàn hai lần. Xem trên cổng VNPay rồi bấm Ghi kết quả hoàn." };
  }
}
