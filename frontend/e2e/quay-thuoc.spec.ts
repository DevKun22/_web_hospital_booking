import { expect, test, type Page } from "@playwright/test";

// Luồng của dược sĩ: từ việc của tôi tới đúng đơn, đối chiếu, cấp, sang đơn tiếp theo, rồi nhập kho.
test.describe.configure({ timeout: 150_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const permissions = ["pharmacy.view", "pharmacy.dispense", "pharmacy.receive", "pharmacy.adjust", "pharmacy.catalog", "prescription.view"];

const order = (id: string, patientName: string, over: Record<string, unknown> = {}, allergies: string | null = null) => ({
  id, prescriptionCode: `PR-${id}`, note: null, issuedAt: "2026-12-24T12:00:00.000Z", readyAt: "2026-12-24T13:35:00.000Z", group: "READY", dispensedAt: null, dispenseNote: null,
  patient: { fullName: patientName, phone: "0900000001" }, doctor: { title: "BS.", user: { fullName: "Bác Sĩ Thử" } }, dispensedBy: null, stockIssueCount: 0,
  appointment: { bookingCode: `BK-${id}`, patientName, appointmentDate: "2026-12-24T00:00:00.000Z", startTime: "08:00", allergies, invoice: { invoiceCode: `INV-${id}`, status: "PAID" } },
  items: [{ id: `${id}-1`, medicineName: "Paracetamol 500 mg", dosage: "1 viên", frequency: "2 lần/ngày", duration: "7 ngày", quantity: 14, unit: "viên", instruction: "Uống sau ăn", medicineId: "m1", dispensedQuantity: 0, fulfillmentStatus: "PENDING", fulfillmentNote: null, medicine: { id: "m1", code: "PARA", name: "Paracetamol", unit: "viên" }, stock: { issue: null, available: 480, lots: [{ batchNumber: "PA01", expiryDate: "2027-03-31", quantity: 14 }], unbatched: 0 } }],
  ...over,
});
const medicine = { id: "m1", code: "PARA", name: "Paracetamol", activeIngredient: "Paracetamol", strength: "500 mg", dosageForm: "Viên nén", unit: "viên", stockQuantity: 480, minStock: 500, unitPrice: 1000, isActive: true, sellableQuantity: 480, expiredQuantity: 0, nearestExpiry: "2027-01-20" };

async function mock(page: Page) {
  const state = {
    orders: [
      order("a", "Trần Thị B", {}, "Penicillin"),
      order("b", "Nguyễn Văn A"),
      order("c", "Lê Văn C", { group: "WAITING_PAYMENT", appointment: { ...order("c", "Lê Văn C").appointment, invoice: { invoiceCode: "INV-c", status: "UNPAID" } } }),
    ],
    receipts: [] as unknown[],
    counts: [] as unknown[],
    /** Bật lên thì mọi lần tải lại đều treo: kết quả thao tác vẫn phải hiện ngay. */
    holdReads: false,
  };
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    if (state.holdReads && req.method() === "GET") await new Promise((resolve) => setTimeout(resolve, 8_000));
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Dược sĩ thử", role: "PHARMACIST", phone: null, email: null, avatar: null, permissions });
    if (path === "/dashboard/pharmacy/prescriptions") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const found = state.orders.filter((item) => item.appointment.patientName.toLowerCase().includes(q));
      const of = (group: string) => found.filter((item) => item.group === group);
      const items = of(url.searchParams.get("group") ?? "READY");
      return reply({ items, counts: { READY: of("READY").length, WAITING_PAYMENT: of("WAITING_PAYMENT").length, STALE: 0, DISPENSED: of("DISPENSED").length }, pagination: { page: 1, total: items.length, totalPages: 1 } });
    }
    const dispensed = path.match(/prescriptions\/(\w+)\/dispense$/);
    if (dispensed) {
      const item = state.orders.find((entry) => entry.id === dispensed[1])!;
      Object.assign(item, { group: "DISPENSED", dispensedAt: "2026-12-24T13:40:00.000Z", dispensedBy: { fullName: "Dược sĩ thử" } });
      Object.assign(item.items[0], { fulfillmentStatus: "DISPENSED", dispensedQuantity: 14, stock: null });
      return reply(item);
    }
    const detail = path.match(/pharmacy\/prescriptions\/(\w+)$/);
    if (detail) return reply(state.orders.find((entry) => entry.id === detail[1]));
    if (path === "/dashboard/pharmacy/medicines") return reply({ items: [medicine], summary: { low: 1, expiring: 1 }, pagination: { page: 1, total: 1, totalPages: 1 } });
    if (path === "/dashboard/pharmacy/medicines/expiry-alerts") return reply({ items: [{ id: "l1", batchNumber: "PA00", expiryDate: "2027-01-20", quantity: 20, status: "EXPIRING", daysLeft: 27, medicine }], summary: { total: 1, expired: 0 } });
    if (path.endsWith("/receipts")) { state.receipts.push(req.postDataJSON()); return reply({}); }
    if (path.endsWith("/adjustments")) { state.counts.push(req.postDataJSON()); return reply({}); }
    if (path.endsWith("/batches")) return reply({ items: [{ id: "l1", batchNumber: "PA00", expiryDate: "2027-01-20", receivedQuantity: 20, quantity: 20, status: "EXPIRING", daysLeft: 27 }], summary: { stockQuantity: 480, sellableQuantity: 480, unbatchedQuantity: 460 } });
    if (path.endsWith("/movements")) return reply({ items: [{ id: "v1", type: "RECEIPT", quantity: 20, balanceAfter: 480, reason: "Nhập kho", createdAt: "2026-12-20T02:00:00.000Z", batch: { id: "l1", batchNumber: "PA00", expiryDate: "2027-01-20" }, actor: { fullName: "Dược sĩ thử" }, prescriptionItem: null }], pagination: { total: 1 } });
    if (path === "/dashboard/pharmacy/medicines/m1") return reply(medicine);
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return state;
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
};
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

for (const width of [390, 1280]) {
  test(`dược sĩ đi từ việc của tôi tới cấp xong hai đơn rồi nhập kho ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const state = await mock(page);
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: /Chờ thu tiền\s*1/ })).toBeVisible();
    await noSideScroll(page);
    await shot(page, `rx-home-${width}`);

    // Bấm một đơn ở trang chủ thì mở đúng đơn đó.
    await page.getByRole("link", { name: /Trần Thị B/ }).click();
    const first = page.getByRole("dialog", { name: /Trần Thị B/ });
    await expect(first.getByText("Dị ứng đã khai báo:")).toBeVisible();
    await expect(first.getByText(/Lấy 14 từ lô PA01, hạn 31\/03\/2027/)).toBeVisible();
    const submit = first.getByRole("button", { name: "Cấp thuốc", exact: true });
    await expect(submit).toBeDisabled();
    await first.getByRole("checkbox").check();
    await shot(page, `rx-order-${width}`);
    state.holdReads = true;
    await submit.click();
    await expect(first.getByRole("heading", { name: "Đã cấp thuốc" })).toBeVisible({ timeout: 4_000 });
    state.holdReads = false;
    await first.getByRole("button", { name: "Đơn tiếp theo: Nguyễn Văn A" }).click();

    // Đơn sau không được thừa hưởng dấu đã đối chiếu của đơn trước.
    const second = page.getByRole("dialog", { name: /Nguyễn Văn A/ });
    await expect(second.getByRole("checkbox")).not.toBeChecked();
    await second.getByRole("checkbox").check();
    await second.getByRole("button", { name: "Cấp thuốc", exact: true }).click();
    await second.getByRole("button", { name: /Hết đơn cấp được ngay/ }).click();
    await expect(page.getByText("Không có đơn nào đang chờ cấp")).toBeVisible();

    // Tìm nhầm tab thì được chỉ sang tab có đơn; đơn chưa trả tiền không cấp được.
    await page.getByRole("textbox", { name: "Tìm đơn" }).fill("Lê");
    await page.getByRole("button", { name: "Chờ thu tiền (1)" }).click();
    await noSideScroll(page);
    await shot(page, `rx-queue-${width}`);
    await page.getByRole("button", { name: /Lê Văn C/ }).click();
    const unpaid = page.getByRole("dialog", { name: /Lê Văn C/ });
    await unpaid.getByRole("checkbox").check();
    await expect(unpaid.getByRole("button", { name: "Cấp thuốc", exact: true })).toBeDisabled();
    await expect(unpaid.getByText("Chưa thanh toán, chưa cấp được.")).toBeVisible();

    await page.goto("/dashboard/medicines?tab=expiring");
    await expect(page.getByRole("tab", { name: /Sắp hết hạn/ })).toHaveAttribute("aria-selected", "true");
    await noSideScroll(page);
    await shot(page, `rx-stock-${width}`);
    // Một nút nhập cho mọi thuốc: tìm, chọn, khai số lượng rồi sang thuốc khác không phải mở lại.
    await page.getByRole("button", { name: "Nhập thuốc", exact: true }).click();
    const search = page.getByRole("dialog", { name: "Nhập thuốc", exact: true });
    await search.getByLabel("Tìm thuốc cần nhập").fill("para");
    await expect(search.getByRole("button", { name: 'Tạo thuốc mới "para"' })).toBeVisible();
    await shot(page, `rx-find-${width}`);
    await search.getByRole("button", { name: /Paracetamol 500 mg/ }).click();
    const receive = page.getByRole("dialog", { name: "Nhập thuốc Paracetamol 500 mg" });
    await receive.getByLabel(/^Số lượng/).fill("50");
    await expect(receive.getByText("sau khi nhập là 530 viên")).toBeVisible();
    await noSideScroll(page);
    await shot(page, `rx-receive-${width}`);
    await receive.getByRole("button", { name: "Nhập và sang thuốc khác" }).click();
    await expect(search.getByLabel("Tìm thuốc cần nhập")).toHaveValue("");
    await search.getByRole("button", { name: /Paracetamol 500 mg/ }).click();
    await expect(receive.getByLabel(/^Số lượng/)).toHaveValue("");
    await receive.getByLabel(/^Số lượng/).fill("5");
    await receive.getByRole("button", { name: "Nhập kho", exact: true }).click();
    await expect(receive).toHaveCount(0);
    expect(state.receipts).toEqual([50, 5].map((quantity) => ({ quantity, reason: "Nhập kho", batchNumber: null, expiryDate: null })));
    await page.getByRole("cell", { name: /Paracetamol 500 mg/ }).click();
    const detail = page.getByRole("dialog", { name: /Paracetamol 500 mg/ });
    await expect(detail.getByText("Lô PA00 · 20 viên")).toBeVisible();
    await shot(page, `rx-lots-${width}`);

    // Kiểm kê: gõ số đếm được của lô, phần chênh do hệ thống tính.
    await detail.getByRole("button", { name: "Kiểm kê" }).click();
    const count = page.getByRole("dialog", { name: "Kiểm kê Paracetamol 500 mg" });
    await count.getByLabel(/^Số đếm được/).fill("20");
    await expect(count.getByRole("button", { name: "Lưu kiểm kê" })).toBeDisabled();
    await count.getByLabel(/^Số đếm được/).fill("17");
    await expect(count.getByText(/Thiếu 3 viên so với hệ thống/)).toBeVisible();
    await noSideScroll(page);
    await shot(page, `rx-count-${width}`);
    await count.getByRole("button", { name: "Lưu kiểm kê" }).click();
    await expect(count).toHaveCount(0);
    expect(state.counts).toEqual([{ delta: -3, reason: "Kiểm kê", batchId: "l1" }]);
  });
}
