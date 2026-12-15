import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const invoice = {
  id: "22222222-2222-4222-8222-222222222222", invoiceCode: "INV-CACHED-UX", status: "UNPAID",
  totalAmount: 100000, finalAmount: 100000, bhytDiscount: 0, createdAt: "2026-12-01T00:00:00Z",
  appointment: { patientName: "Nguyễn Thử Nghiệm", dependentProfileId: null, department: { name: "Nội tổng quát" } },
};

for (const width of [390, 1280]) {
  test(`hóa đơn giữ nội dung khi làm mới lỗi và thử lại được ở ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    let status = 200;
    let release!: () => void;
    let hold = false;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/nguoi-kham/portal/hoa-don?*", async (route) => {
      if (hold) await gate;
      await route.fulfill({
        status,
        json: status === 200
          ? { success: true, data: [invoice], meta: { totalPages: 1, page: 1, total: 1, limit: 50 } }
          : { success: false, message: "Dịch vụ tạm thời gián đoạn" },
      });
    });
    await page.goto("/tai-khoan/hoa-don");
    await expect(page.getByText(/INV-CACHED-UX/)).toBeVisible();
    status = 503;
    await page.getByRole("button", { name: "Làm mới", exact: true }).click();
    await expect(page.getByRole("alert").getByText("Chưa làm mới được dữ liệu")).toBeVisible();
    await expect(page.getByText(/INV-CACHED-UX/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("hoa-don-loi-lam-moi.png"), fullPage: true });
    status = 200;
    hold = true;
    try {
      await page.getByRole("button", { name: "Thử lại", exact: true }).click();
      await expect(page.getByRole("button", { name: "Đang thử lại…", exact: true })).toBeDisabled();
    } finally {
      release();
    }
    await expect(page.getByText("Chưa làm mới được dữ liệu", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/INV-CACHED-UX/)).toBeVisible();
    status = 401;
    await page.getByRole("button", { name: "Làm mới", exact: true }).click();
    await expect(page.getByText(/INV-CACHED-UX/)).toHaveCount(0);
  });
}

test("lỗi tải hóa đơn lần đầu có nút thử lại và không báo danh sách trống", async ({ page }) => {
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  let failed = true;
  await page.route("**/api/nguoi-kham/portal/hoa-don?*", (route) => route.fulfill({
    status: failed ? 503 : 200,
    json: failed ? { success: false, message: "Dịch vụ tạm thời gián đoạn" } : { success: true, data: [], meta: { totalPages: 0 } },
  }));
  await page.goto("/tai-khoan/hoa-don");
  await expect(page.getByRole("alert").getByText("Chưa tải được dữ liệu")).toBeVisible();
  await expect(page.getByText("Chưa có hóa đơn", { exact: true })).toHaveCount(0);
  failed = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chưa có hóa đơn", exact: true })).toBeVisible();
});
