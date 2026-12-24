import { expect, test } from "@playwright/test";

// Người khám trả tiền trên app trong lúc nhân viên đang mở hóa đơn ở quầy: hộp chi tiết phải tự đổi theo, không chờ F5.
test.describe.configure({ timeout: 120_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };

test("hóa đơn đang mở tự đổi trạng thái, hộp thu tiền báo và khóa nút", async ({ page }) => {
  await page.clock.install();
  const invoice = {
    id: "i1", invoiceCode: "INV-THU", barcode: "BC1", status: "UNPAID", paymentMethod: null as string | null, paidAt: null as string | null, paymentReference: null,
    totalAmount: 810000, bhytDiscount: 0, finalAmount: 810000, amountDue: 810000, refundPendingAmount: 0, createdAt: "2026-12-24T07:00:00.000Z", updatedAt: "2026-12-24T07:00:00.000Z",
    patient: { id: "p1", fullName: "Người Thử", phone: "0900000000", email: null },
    appointment: { id: "a1", bookingCode: "BK1", appointmentDate: "2026-12-24T00:00:00.000Z", startTime: "08:00", endTime: "08:30", status: "COMPLETED", department: { id: "dep", name: "Khoa tổng quát" }, package: null, doctor: { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử" } } },
    items: [{ id: "l1", description: "Phí khám", quantity: 1, unitPrice: 810000, amount: 810000 }], supplements: [], paymentTransactions: [],
  };
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") {
      return reply({ id: "u1", fullName: "Nhân viên thử", role: "ADMIN", phone: null, email: null, avatar: null, permissions: ["invoice.view", "invoice.collect", "invoice.refund"] });
    }
    if (path === "/dashboard/invoices/i1") return reply(invoice);
    // Danh sách "Chưa thanh toán": trả xong là hóa đơn rời danh sách, chi tiết không được phụ thuộc vào đó.
    const items = path === "/dashboard/invoices" && invoice.status === "UNPAID" ? [invoice] : [];
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } });
  });

  await page.goto("/dashboard/invoices");
  await page.getByRole("cell", { name: /INV-THU/ }).click();
  await page.getByRole("button", { name: "Ghi nhận thu tại quầy" }).click();
  const pay = page.getByRole("dialog", { name: "Ghi nhận thu tại quầy" });
  await expect(pay.getByRole("button", { name: "Xác nhận đã thu" })).toBeEnabled();

  Object.assign(invoice, { status: "PAID", paymentMethod: "VNPAY", paidAt: "2026-12-24T13:00:12.000Z", amountDue: 0 });
  await page.clock.fastForward(31_000);

  await expect(pay.getByText(/vừa chuyển sang "Đã thanh toán" ở nơi khác/)).toBeVisible();
  await expect(pay.getByRole("button", { name: "Xác nhận đã thu" })).toBeDisabled();
  await pay.getByRole("button", { name: "Đóng", exact: true }).last().click();
  await expect(page.getByRole("button", { name: "Ghi nhận thu tại quầy" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hoàn tiền" })).toBeVisible();
});
