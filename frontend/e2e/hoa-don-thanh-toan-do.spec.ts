import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

// Hóa đơn chưa trả còn giao dịch bỏ dở: trang phải tự biết từ dữ liệu máy chủ, trả tiếp thì hỏi lại trước rồi mới xin mã mới.
const envelope = (data: unknown) => ({ success: true, data });
type Ongoing = { id: string; provider: string; transactionCode: string; underReview: boolean } | null;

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
const pending: Ongoing = { id: "p1", provider: "VNPAY", transactionCode: "TX1", underReview: false };

for (const width of [390, 1280]) {
  test(`giao dịch bỏ dở: nói rõ, trả tiếp thì hỏi lại rồi lấy mã mới ở ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const state = { ongoing: pending as Ongoing, status: "UNPAID" };
    const calls = await open(page, state);
    await expect(page.getByText("Chưa nhận được kết quả thanh toán")).toBeVisible();
    await page.screenshot({ path: info.outputPath("bo-do.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.getByRole("button", { name: "Tôi đã trả, kiểm tra lại" }).click();
    await expect(page.getByText("VNPay chưa gửi kết quả.", { exact: false })).toBeVisible();
    const before = calls.length;
    await page.getByRole("button", { name: "Thanh toán tiếp" }).click();
    await expect.poll(() => calls.includes("tao-ma")).toBe(true);
    expect(calls.slice(before)[0]).toBe("hoa-don");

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

test("đang bị giữ để kiểm tra thì không mời trả lại", async ({ page }) => {
  await open(page, { ongoing: { ...pending!, underReview: true } });
  await expect(page.getByText("Giao dịch đang được kiểm tra")).toBeVisible();
  await expect(page.getByRole("button", { name: /Thanh toán/ })).toHaveCount(0);
});

test("trang kết quả dẫn về đúng hóa đơn: từ app thì mở app, từ web thì mở web", async ({ page }) => {
  const id = "11111111-2222-4333-8444-555555555555";
  await page.goto(`/thanh-toan/ket-qua?status=success&orderId=TX1&invoice=${id}&app=1`);
  await expect(page.getByRole("link", { name: "Quay lại ứng dụng" })).toHaveAttribute("href", `devkuncare://app/invoices/${id}`);
  await page.goto(`/thanh-toan/ket-qua?status=success&orderId=TX1&invoice=${id}`);
  await expect(page.getByRole("link", { name: "Xem hóa đơn" })).toHaveAttribute("href", `/tai-khoan/hoa-don/${id}`);
  await page.goto("/thanh-toan/ket-qua?status=success&invoice=../../x");
  await expect(page.getByRole("link", { name: "Xem hóa đơn" })).toHaveAttribute("href", "/tai-khoan/hoa-don");
});
