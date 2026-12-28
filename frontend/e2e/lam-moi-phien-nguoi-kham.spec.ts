import { expect, test, type Page } from "@playwright/test";

const MOCK = "http://127.0.0.1:4100";
const WEB = "http://localhost:3200";
const REFRESH_COOKIE = "hb_patient_refresh";
const ACCESS_COOKIE = "hb_patient_access";
const FILE = "/api/nguoi-kham/tep/11111111-1111-4111-8111-111111111111";

test.describe.configure({ timeout: 120_000 });

const control = (page: Page, data: object) => page.request.post(`${MOCK}/__control`, { data });
const refreshCount = async (page: Page) => (await (await page.request.get(`${MOCK}/__state`)).json()).state.calls.refresh;
const setSession = (page: Page, withExpiredAccess = false) => page.context().addCookies([
  { name: REFRESH_COOKIE, value: "e2e-refresh-token", url: WEB, httpOnly: true },
  ...(withExpiredAccess ? [{ name: ACCESS_COOKIE, value: "e2e-expired-access", url: WEB, httpOnly: true }] : []),
]);

test.beforeEach(async ({ page }) => {
  await control(page, { reset: true, refreshMode: "ok" });
});

test("hai tab mở cổng người khám cùng lúc chỉ xoay phiên một lần", async ({ page, context }) => {
  const second = await context.newPage();
  await setSession(page, true);

  const visits = [page, second].map((tab) => tab.waitForResponse(
    (response) => response.url().endsWith("/api/nguoi-kham/phien") && response.status() === 401,
    { timeout: 60_000 },
  ));
  // Giữ lượt làm mới đầu tiên cho đến khi cả hai tab đã nhận yêu cầu làm mới.
  await context.route("**/api/nguoi-kham/phien/lam-moi", async (route) => {
    await Promise.all(visits);
    await route.continue();
  });

  const renewed = [page, second].map((tab) => tab.waitForResponse(
    (response) => response.url().endsWith("/api/nguoi-kham/phien") && response.status() === 200,
    { timeout: 60_000 },
  ));
  await Promise.all([page.goto("/tai-khoan/lich-hen"), second.goto("/tai-khoan/hoa-don")]);
  await expect(page.getByRole("heading", { name: "Lịch hẹn", exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(second.getByRole("heading", { name: "Hóa đơn", exact: true })).toBeVisible({ timeout: 45_000 });
  // Khung và tiêu đề hiện trước khi phiên làm mới xong, nên chờ tới lúc lượt làm mới đã qua ở cả hai tab.
  await Promise.all(renewed);
  expect(await refreshCount(page)).toBe(1);
  expect((await context.cookies()).find((cookie) => cookie.name === REFRESH_COOKIE)?.value).toBe("e2e-renewed-refresh");
});

test("lỗi tạm thời giữ cookie, phiên hết hạn chuyển về đăng nhập", async ({ page, context }) => {
  await setSession(page, true);
  await control(page, { refreshMode: "unavailable" });
  await page.goto("/tai-khoan/lich-hen");
  await expect(page.getByText("Chưa kiểm tra được phiên đăng nhập")).toBeVisible({ timeout: 30_000 });
  expect((await context.cookies()).find((cookie) => cookie.name === REFRESH_COOKIE)?.value).toBe("e2e-refresh-token");

  await control(page, { refreshMode: "expired" });
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page).toHaveURL(/\/tai-khoan\/dang-nhap/, { timeout: 30_000 });
  expect((await context.cookies()).some((cookie) => cookie.name === REFRESH_COOKIE)).toBe(false);
});

test("mở thẳng tệp kết quả vẫn dùng được khi cookie truy cập đã hết", async ({ page }) => {
  await setSession(page);
  await page.goto(FILE);
  await expect(page.getByText("Tep ket qua thu nghiem")).toBeVisible({ timeout: 35_000 });
  expect(await refreshCount(page)).toBe(1);
});
