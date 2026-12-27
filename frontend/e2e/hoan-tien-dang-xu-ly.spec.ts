import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Yêu cầu hoàn đã gửi VNPay nhưng chưa có kết quả: quầy phải thấy và chỉ ghi kết quả, người khám biết tiền đang được hoàn.
const waiting = { amount: 378000, requestedAt: "2026-12-21T03:00:00.000Z", note: "Yêu cầu hoàn tiền đã gửi qua VNPay, cơ sở khám đang chờ kết quả. Hoàn xong, bạn sẽ nhận được thông báo." };
const invoice = {
  id: "i1", invoiceCode: "INV-HOAN", barcode: "1", totalAmount: 378000, bhytDiscount: 0, finalAmount: 378000, status: "PAID", paymentMethod: "VNPAY", paymentReference: "14000001",
  paidAt: "2026-12-20T03:00:00.000Z", refundReason: null, refundReference: null, refundedAt: null, refundedAmount: 0, refundPendingAmount: 0, amountDue: 0,
  createdAt: "2026-12-20T02:00:00.000Z", updatedAt: "2026-12-21T03:00:00.000Z", items: [{ id: "l1", type: "EXAMINATION", description: "Phí khám", quantity: 1, unitPrice: 378000, amount: 378000, sortOrder: 0, refundedAt: null }],
  supplements: [], paymentTransactions: [], refundInProgress: waiting as typeof waiting | null,
  patient: { id: "p1", fullName: "Người Khám Thử", phone: "0900000001" },
  appointment: { id: "a1", bookingCode: "HB-HOAN", patientName: "Người Khám Thử", patientPhone: "0900000001", appointmentDate: "2026-12-20T00:00:00.000Z", startTime: "08:00", endTime: "08:30", hasBHYT: false, department: { id: "k1", name: "Nội tổng quát" }, doctor: { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử" } }, package: null },
};
const shot = (page: Page, name: string) => (process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) : undefined);

test("quầy: hóa đơn chờ VNPay hoàn nằm trong việc cần làm, chỉ ghi kết quả hoặc gỡ yêu cầu", async ({ page }) => {
  let current = { ...invoice };
  const writes: string[] = [];
  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/.*)$/, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    const method = route.request().method();
    const reply = (data: unknown) => route.fulfill({ headers: { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" }, json: { success: true, data } });
    if (method === "OPTIONS") return route.fallback();
    if (method !== "GET") {
      writes.push(`${method} ${path}`);
      current = { ...current, refundInProgress: null };
      return reply(current);
    }
    if (path.endsWith("/me")) return reply({ id: "u1", fullName: "Thu ngân thử", role: "ADMIN", permissions: ["invoice.view", "invoice.manage", "invoice.collect", "invoice.refund"] });
    if (path === "/dashboard/invoices/i1/medicine-refund") return reply({ total: 0, lines: [] });
    if (path === "/dashboard/invoices/i1") return reply(current);
    const items = path === "/dashboard/invoices" && (!url.searchParams.has("refundPending") || current.refundInProgress) ? [current] : [];
    return reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } });
  });
  await page.goto("/dashboard/invoices");
  await page.getByRole("button", { name: /Chờ hoàn tiền/ }).click();
  await expect(page.getByText(/Chờ VNPay hoàn 378\.000/).first()).toBeVisible();
  await page.getByRole("button", { name: "Ghi kết quả hoàn" }).click();
  const dialog = page.getByRole("dialog", { name: "Hoàn tiền" });
  await expect(dialog.getByText(/Đã gửi yêu cầu hoàn 378\.000.*10:00/)).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(2);
  await shot(page, "hoan-1-quay");
  await dialog.getByRole("radio", { name: /Không hoàn được/ }).check();
  await dialog.getByRole("button", { name: "Gỡ yêu cầu hoàn" }).click();
  await expect(dialog.getByText("Đánh dấu xác nhận trước khi gỡ.")).toBeVisible();
  expect(writes).toEqual([]);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Gỡ yêu cầu hoàn" }).click();
  await expect.poll(() => writes).toEqual(["DELETE /dashboard/invoices/i1/refund/vnpay"]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Đã gỡ yêu cầu hoàn. Có thể hoàn lại bằng cách khác.")).toBeVisible();
  // Trong chi tiết hóa đơn vẫn có nút hoàn.
  await page.getByRole("tab", { name: "Tất cả" }).click();
  await page.getByText("INV-HOAN").first().click();
  await expect(page.getByRole("button", { name: "Hoàn tiền", exact: true })).toBeVisible();
});

test("người khám: hóa đơn nói rõ đang xử lý hoàn, số tiền và lúc gửi", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  await page.route(/\/portal\//, (route) => (/\/hoa-don\/i1$/.test(route.request().url()) ? route.fulfill({ json: { success: true, data: invoice } }) : route.fallback()));
  await page.goto("/tai-khoan/hoa-don/i1");
  const notice = page.getByRole("region", { name: "Đang hoàn tiền" });
  await expect(notice.getByRole("heading")).toContainText("378.000");
  await expect(notice).toContainText("đang chờ kết quả");
  await expect(notice).toContainText("Gửi lúc");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await shot(page, "hoan-2-nguoi-kham");
});
