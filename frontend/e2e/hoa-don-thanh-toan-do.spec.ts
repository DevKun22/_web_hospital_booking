import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

// Hóa đơn đang mở thanh toán ở một nơi: mọi nơi khác tự biết từ dữ liệu máy chủ và không mời trả thêm cho tới khi xong hoặc hết giờ.
const envelope = (data: unknown) => ({ success: true, data });
type Ongoing = { id: string; provider: string; transactionCode: string; underReview: boolean; expiredAt: string } | null;

const open = async (page: Page, state: { ongoing: Ongoing; status?: string }) => {
  const calls: string[] = [];
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  await page.route(/\/portal\//, async (route) => {
    const url = route.request().url();
    if (/\/hoa-don\/i1\/thanh-toan$/.test(url)) {
      calls.push("tao-ma");
      return route.fulfill({ json: envelope({ id: "p2", status: "PENDING", transactionCode: "TX2", paymentUrl: null }) });
    }
    if (/\/hoa-don\/i1$/.test(url)) {
      calls.push("hoa-don");
      return route.fulfill({
        json: envelope({
          id: "i1", invoiceCode: "INV-THU", status: state.status ?? "UNPAID", createdAt: "2026-12-24T07:00:00.000Z",
          paymentMethod: state.status === "PAID" ? "VNPAY" : null, paidAt: state.status === "PAID" ? "2026-12-24T07:30:00.000Z" : null,
          totalAmount: 900000, bhytDiscount: 90000, finalAmount: 810000, supplements: [], onlinePayment: state.ongoing,
          appointment: { id: "v1", bookingCode: "HB-THU", patientName: "Người Thử", appointmentDate: "2026-12-24", startTime: "08:00", endTime: "08:30", department: { name: "Khoa tổng quát" } },
          items: [{ id: "l1", description: "Phí khám", quantity: 1, unitPrice: 900000, amount: 900000 }],
        }),
      });
    }
    if (/kha-nang-thanh-toan/.test(url)) return route.fulfill({ json: envelope({ providers: [{ provider: "VNPAY", label: "VNPay" }] }) });
    return route.fallback();
  });
  await page.goto("/tai-khoan/hoa-don/i1");
  return calls;
};
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const pending = (): Ongoing => ({ id: "p1", provider: "VNPAY", transactionCode: "TX1", underReview: false, expiredAt: inMinutes(8) });

for (const width of [390, 1280]) {
  test(`đang mở ở nơi khác: khóa và đếm lùi, xong thì tự đổi ở ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const state = { ongoing: pending(), status: "UNPAID" };
    const calls = await open(page, state);
    await expect(page.getByText("Đang mở thanh toán ở trang VNPay")).toBeVisible();
    await expect(page.getByText(/^7:[0-5]\d$/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Thanh toán/ })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("bo-do.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.getByRole("button", { name: "Tôi đã trả, kiểm tra lại" }).click();
    await expect(page.getByText("VNPay chưa gửi kết quả.", { exact: false })).toBeVisible();
    expect(calls).not.toContain("tao-ma");

    // Cổng báo xong thì trang tự đổi, không còn nút trả tiền.
    Object.assign(state, { ongoing: null, status: "PAID" });
    await expect(page.getByText("VNPay ·", { exact: false })).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole("button", { name: /Thanh toán/ })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("da-tra.png"), fullPage: true });
  });
}

test("chưa trả: nút chỉ ghi việc và số tiền, tên cổng ở dòng dưới", async ({ page }) => {
  await open(page, { ongoing: null });
  await expect(page.getByRole("button", { name: "Thanh toán online · 810.000 đ" })).toBeVisible();
  await expect(page.getByText("Qua VNPay.")).toBeVisible();
});

test("hết giờ hoặc bị hủy ở nơi kia thì nút thanh toán tự hiện lại", async ({ page }) => {
  const state = { ongoing: pending() };
  await open(page, state);
  await expect(page.getByText("Đang mở thanh toán ở trang VNPay")).toBeVisible();
  state.ongoing = null;
  await expect(page.getByRole("button", { name: "Thanh toán online · 810.000 đ" })).toBeVisible({ timeout: 12_000 });
});

test("vừa bấm trả thì nơi khác đã mở trước: báo lý do và chuyển sang đếm lùi, không rời trang", async ({ page }) => {
  const state = { ongoing: null as Ongoing };
  await open(page, state);
  await page.route(/\/hoa-don\/i1\/thanh-toan$/, (route) => {
    state.ongoing = pending();
    return route.fulfill({ status: 409, json: { success: false, code: "ONLINE_PAYMENT_OPEN", message: "Hóa đơn đang có một giao dịch thanh toán mở. Thử lại sau 8 phút." } });
  });
  await page.getByRole("button", { name: /Thanh toán online/ }).click();
  await expect(page.getByText("Hóa đơn đang có một giao dịch thanh toán mở.", { exact: false })).toBeVisible();
  await expect(page.getByText(/^7:[0-5]\d$/)).toBeVisible();
  await expect(page).toHaveURL(/hoa-don\/i1$/);
});

test("đang bị giữ để kiểm tra thì không mời trả lại", async ({ page }) => {
  await open(page, { ongoing: { ...pending()!, underReview: true } });
  await expect(page.getByText("Giao dịch đang được kiểm tra")).toBeVisible();
  await expect(page.getByRole("button", { name: /Thanh toán/ })).toHaveCount(0);
});

test("trang kết quả dẫn về đúng hóa đơn: từ app thì mở app, từ web thì mở web", async ({ page }) => {
  const id = "11111111-2222-4333-8444-555555555555";
  await page.goto(`/thanh-toan/ket-qua?status=success&orderId=TX1&invoice=${id}&app=1`);
  await expect(page.getByRole("link", { name: "Quay lại ứng dụng" })).toHaveAttribute("href", `devkuncare://app/invoices/${id}`);
  await page.goto(`/thanh-toan/ket-qua?status=success&orderId=TX1&invoice=${id}`);
  await expect(page.getByRole("link", { name: "Xem hóa đơn" })).toHaveAttribute("href", `/tai-khoan/hoa-don/${id}`);
  await page.goto(`/thanh-toan/ket-qua?status=surplus&orderId=TX1&invoice=${id}`);
  await expect(page.getByRole("heading", { name: "Bạn đã trả thừa một khoản" })).toBeVisible();
  await page.goto("/thanh-toan/ket-qua?status=success&invoice=../../x");
  await expect(page.getByRole("link", { name: "Xem hóa đơn" })).toHaveAttribute("href", "/tai-khoan/hoa-don");
});
