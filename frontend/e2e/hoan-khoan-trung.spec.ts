import { expect, test, type Page, type Route } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Khoản trả trùng được hoàn riêng: quầy thấy đúng giao dịch nào thừa, hóa đơn vẫn "Đã thanh toán", người khám được báo.
const payment = { provider: "VNPAY", status: "SUCCESS", amount: 1348000, paidAt: "2026-12-28T15:46:25.000Z", expiredAt: "2026-12-28T15:51:00.000Z", createdAt: "2026-12-28T15:41:15.000Z", updatedAt: "2026-12-28T15:46:25.000Z", refundMethod: null, refundReference: null, refundAttemptedAt: null, refundedAt: null, surplusReason: null };
const extra = { ...payment, id: "p2", transactionCode: "PAY-TRUNG", providerOrderId: "15783610", surplusReason: "DUPLICATE" };
const invoice = {
  id: "i1", invoiceCode: "INV-TRUNG", barcode: "1", totalAmount: 1348000, bhytDiscount: 0, finalAmount: 1348000, status: "PAID", paymentMethod: "VNPAY", paymentReference: "15783609",
  paidAt: "2026-12-28T15:46:25.000Z", refundReason: null, refundReference: null, refundedAt: null, refundedAmount: 0, refundPendingAmount: 0, amountDue: 0,
  createdAt: "2026-12-28T15:00:00.000Z", updatedAt: "2026-12-28T15:46:25.000Z", items: [{ id: "l1", type: "EXAMINATION", description: "Phí khám", quantity: 1, unitPrice: 1348000, amount: 1348000, sortOrder: 0, refundedAt: null }],
  supplements: [], refundInProgress: null,
  paymentTransactions: [{ ...payment, id: "p1", transactionCode: "PAY-GOC", providerOrderId: "15783609" }, extra],
  patient: { id: "p1", fullName: "Người Khám Thử", phone: "0900000001" },
  appointment: { id: "a1", bookingCode: "HB-TRUNG", patientName: "Người Khám Thử", patientPhone: "0900000001", appointmentDate: "2026-12-28T00:00:00.000Z", startTime: "08:00", endTime: "08:30", hasBHYT: false, department: { id: "k1", name: "Nội tổng quát" }, doctor: { id: "d1", title: "BS", user: { fullName: "Bác Sĩ Thử" } }, package: null },
};
const shot = (page: Page, name: string) => (process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) : undefined);

type Reply = (data: unknown) => Promise<void>;
const openCounter = async (page: Page, state: { current: typeof invoice }, write: (route: Route, call: string, reply: Reply) => Promise<void>) => {
  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/.*)$/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const method = route.request().method();
    const reply = (data: unknown) => route.fulfill({ headers: { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" }, json: { success: true, data } });
    if (method === "OPTIONS") return route.fallback();
    if (method !== "GET") {
      return write(route, `${method} ${path}`, reply);
    }
    if (path.endsWith("/me")) return reply({ id: "u1", fullName: "Thu ngân thử", role: "ADMIN", permissions: ["invoice.view", "invoice.manage", "invoice.collect", "invoice.refund"] });
    if (path === "/dashboard/invoices/i1") return reply(state.current);
    const items = path === "/dashboard/invoices" ? [state.current] : [];
    return reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } });
  });
  await page.goto("/dashboard/invoices");
};

test("quầy: hoàn đúng khoản trùng, thiếu số phiếu hoặc nhập nhầm mã thanh toán thì chưa gửi", async ({ page }) => {
  const state = { current: structuredClone(invoice) };
  const writes: Array<{ call: string; body: unknown }> = [];
  await openCounter(page, state, async (route, call, reply) => {
    writes.push({ call, body: route.request().postDataJSON() });
    state.current = { ...state.current, paymentTransactions: state.current.paymentTransactions.map((item) => (item.id === "p2" ? { ...item, refundedAt: "2026-12-29T02:00:00.000Z", refundReference: "PC-01", refundMethod: "CASH" } : item)) } as unknown as typeof invoice;
    return reply(state.current);
  });
  await page.getByRole("tab", { name: "Tất cả" }).click();
  await expect(page.getByText(/Trả trùng, chờ hoàn 1\.348\.000/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Hoàn khoản trùng" })).toBeVisible();

  // Trong chi tiết: chỉ giao dịch thừa có nút hoàn.
  await page.getByText("INV-TRUNG").first().click();
  const row = page.locator(".ds-labrow", { hasText: "PAY-TRUNG" });
  await expect(row).toContainText("Trả trùng, chờ hoàn");
  await expect(page.locator(".ds-labrow", { hasText: "PAY-GOC" }).getByRole("button")).toHaveCount(0);
  await shot(page, "trung-1-chi-tiet");
  await row.getByRole("button", { name: "Hoàn khoản trùng" }).click();

  const dialog = page.getByRole("dialog", { name: "Hoàn khoản trùng" });
  await expect(dialog).toContainText("PAY-TRUNG");
  await expect(dialog.getByRole("button", { name: /Hoàn 1\.348\.000.*qua VNPay/ })).toBeVisible();
  await shot(page, "trung-2-hop-hoan");
  await dialog.getByRole("radio", { name: /Trả tiền mặt/ }).check();
  const save = dialog.getByRole("button", { name: /Ghi nhận đã hoàn/ });
  await save.click();
  await expect(dialog.getByText("Nhập số phiếu chi.")).toBeVisible();
  await dialog.getByLabel(/Số phiếu chi/).fill("15783610");
  await dialog.getByRole("checkbox").check();
  await save.click();
  await expect(dialog.getByText("không phải mã hoàn tiền", { exact: false })).toBeVisible();
  expect(writes).toEqual([]);
  await dialog.getByLabel(/Số phiếu chi/).fill("PC-01");
  await save.click();
  await expect.poll(() => writes).toEqual([{ call: "PATCH /dashboard/invoices/i1/payments/p2/refund", body: { method: "CASH", reference: "PC-01" } }]);
  await expect(page.getByRole("dialog", { name: "Hoàn khoản trùng" })).toHaveCount(0);
  await expect(row).toContainText("Trả trùng, đã hoàn");
  await expect(row.getByRole("button")).toHaveCount(0);
});

test("quầy: VNPay không trả lời thì chuyển sang chờ kết quả, không mời gửi lại", async ({ page }) => {
  const state = { current: structuredClone(invoice) };
  await openCounter(page, state, async (route) => {
    state.current = { ...state.current, paymentTransactions: state.current.paymentTransactions.map((item) => (item.id === "p2" ? { ...item, refundAttemptedAt: "2026-12-28T16:46:30.000Z" } : item)) } as unknown as typeof invoice;
    return route.fulfill({ status: 502, headers: { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" }, json: { success: false, code: "VNPAY_REFUND_UNVERIFIED", message: "Hệ thống đang gặp lỗi. Vui lòng thử lại sau." } });
  });
  await page.getByRole("tab", { name: "Tất cả" }).click();
  await page.getByRole("button", { name: "Hoàn khoản trùng" }).click();
  const dialog = page.getByRole("dialog", { name: "Hoàn khoản trùng" });
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: /qua VNPay/ }).click();
  await expect(page.getByText("VNPay chưa trả lời", { exact: false })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/Trả trùng, chờ VNPay hoàn/).first()).toBeVisible();
  await shot(page, "trung-4-vnpay-im");
  await page.getByRole("button", { name: "Ghi kết quả hoàn" }).click();
  await expect(dialog.getByRole("radio")).toHaveCount(2);
  await expect(dialog.getByRole("button", { name: /qua VNPay/ })).toHaveCount(0);
});

for (const width of [390, 1280]) {
  test(`người khám: thấy khoản trả hai lần đang chờ hoàn, hóa đơn vẫn đã thanh toán ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    const mine = { ...invoice, surplusPayments: [{ id: "p2", transactionCode: "PAY20261228247592", amount: 1348000, state: "WAITING", title: "Bạn đã trả hai lần", note: "Cơ sở khám sẽ hoàn lại 1.348.000 đ. Bạn không cần trả thêm.", refundedAt: null }] };
    await page.route(/\/portal\//, (route) => (/\/hoa-don\/i1$/.test(route.request().url()) ? route.fulfill({ json: { success: true, data: mine } }) : route.fallback()));
    await page.goto("/tai-khoan/hoa-don/i1");
    const notice = page.getByRole("region", { name: "Bạn đã trả hai lần" });
    await expect(notice).toContainText("Bạn không cần trả thêm.");
    await expect(notice).toContainText("PAY20261228247592");
    await expect(page.getByRole("button", { name: /Thanh toán/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await shot(page, `trung-3-nguoi-kham-${width}`);
  });
}
