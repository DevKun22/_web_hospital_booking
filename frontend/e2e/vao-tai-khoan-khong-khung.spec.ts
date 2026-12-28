import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const envelope = (data: unknown) => ({ success: true, data });
const user = { id: "11111111-1111-4111-8111-111111111111", fullName: "Nguyễn Thử Nghiệm", email: "thu@example.test", phone: null };
const SESSION_DELAY_MS = 4_000;

// Đầu trang đã biết người đang đăng nhập thì vào cổng phải thấy khung ngay, không chờ hỏi lại phiên.
for (const width of [390, 1280]) {
  test(`bấm Tài khoản khi đã đăng nhập thì không phải chờ kiểm tra phiên ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    let delay = 0;
    await page.route("**/api/nguoi-kham/phien", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, delay));
      await route.fulfill({ json: envelope(user) });
    });
    // Máy chủ dev biên dịch trang ở lần mở đầu: mở trước để số đo chỉ còn phần chờ của người dùng.
    await page.goto("/tai-khoan");
    const portalNav = width < 1024 ? page.getByRole("link", { name: /^Thông báo/ }) : page.getByRole("navigation", { name: "Cổng thông tin người khám" });
    await expect(portalNav).toBeVisible({ timeout: 60_000 });

    await page.goto("/chuyen-khoa");
    if (width >= 1024) await page.getByRole("button", { name: /^Tài khoản của/ }).click();
    else await page.waitForLoadState("networkidle");
    delay = SESSION_DELAY_MS;
    const link = width < 1024
      ? page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Tài khoản" })
      : page.getByRole("link", { name: "Tổng quan tài khoản" });
    const start = Date.now();
    await link.click();
    await expect(portalNav).toBeVisible();
    const waited = Date.now() - start;
    console.log(`[do] ${width}px: ${waited} ms`);
    expect(waited).toBeLessThan(SESSION_DELAY_MS);
  });
}

test("khách bấm Tài khoản ở thanh dưới thì vào thẳng trang đăng nhập", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: envelope(null) }));
  await page.goto("/chuyen-khoa");
  const link = page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Tài khoản" });
  await expect(link).toHaveAttribute("href", "/tai-khoan/dang-nhap?next=/tai-khoan");
  await link.click();
  await expect(page).toHaveURL(/\/tai-khoan\/dang-nhap\?next=/);
});

test("mở thẳng cổng: dữ liệu tải song song với hỏi phiên, và chỉ hỏi phiên một lần", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  let answered = false;
  let sessionAsks = 0;
  let overviewBeforeSession = false;
  await page.route("**/api/nguoi-kham/portal/tong-quan", (route) => {
    overviewBeforeSession ||= !answered;
    return route.fulfill({ json: envelope({ upcoming: { total: 0, items: [] }, todos: { total: 0, items: [] }, lastVisit: { item: null } }) });
  });
  await page.route("**/api/nguoi-kham/phien", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    answered = true;
    await route.fulfill({ json: envelope(user) });
  });
  // Máy chủ dev dựng trang hai lần nên lần hỏi đầu bị hủy; chỉ đếm lần hỏi chạy trọn.
  page.on("requestfinished", (request) => { if (request.url().endsWith("/api/nguoi-kham/phien")) sessionAsks += 1; });
  await page.goto("/tai-khoan");
  await expect(page.getByRole("heading", { name: user.fullName })).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(500);
  expect(overviewBeforeSession).toBe(true);
  expect(sessionAsks).toBe(1);
});
