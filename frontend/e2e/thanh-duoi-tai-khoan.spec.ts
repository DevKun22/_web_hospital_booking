import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const envelope = (data: unknown) => ({ success: true, data });
const user = { id: "11111111-1111-4111-8111-111111111111", fullName: "Nguyễn Thử Nghiệm", email: "thu@example.test", phone: null };
const shot = process.env.SHOT_DIR;

test("điện thoại: thanh dưới của tài khoản gồm việc của tài khoản, nằm gọn trong thanh, đánh dấu mục vừa bấm ngay", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: envelope(user) }));
  await page.route("**/api/nguoi-kham/portal/**", (route) => route.fulfill({ json: envelope([]) }));
  await page.route("**/api/nguoi-kham/portal/thong-bao/so-chua-doc", (route) => route.fulfill({ json: envelope({ unreadCount: 2 }) }));
  await page.route("**/api/nguoi-kham/portal/tong-quan", (route) => route.fulfill({ json: envelope({ upcoming: { total: 0, items: [] }, todos: [], lastVisit: { appointment: null, related: null } }) }));
  await page.goto("/tai-khoan");

  const nav = page.getByRole("navigation", { name: "Điều hướng tài khoản" });
  await expect(nav.locator(".public-bottom-nav__item")).toHaveText(["Tổng quan", "Lịch hẹn", "Kết quả", "Hóa đơn", "Cá nhân"], { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: user.fullName })).toBeVisible();
  // Chưa có lịch: chỉ một nút đặt lịch trên màn.
  await expect(page.locator('main a[href="/dat-lich"]:visible')).toHaveCount(1);
  if (shot) await page.screenshot({ path: `${shot}/tb-1.png` });

  // Không mục nào nhô ra khỏi thanh và các nhãn thẳng hàng.
  const bar = (await nav.boundingBox())!;
  const labels = await nav.locator(".public-bottom-nav__item > span:last-child").evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
  expect(new Set(labels).size).toBe(1);
  for (const item of await nav.locator(".public-bottom-nav__item > span").all()) expect((await item.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y);

  // Trang mới còn đang tải: mục vừa bấm đã được đánh dấu.
  const invoices = nav.getByRole("link", { name: "Hóa đơn" });
  await page.route(/hoa-don.*_rsc=/, async (route) => { await new Promise((done) => setTimeout(done, 1_500)); await route.continue(); });
  await invoices.click();
  await expect(invoices).toHaveAttribute("data-active", "true", { timeout: 1_000 });
  await expect(page).toHaveURL(/\/tai-khoan\/hoa-don$/, { timeout: 60_000 });
  await expect(invoices).toHaveAttribute("aria-current", "page");

  await nav.getByRole("button", { name: "Cá nhân" }).click();
  const sheet = page.getByRole("dialog", { name: "Cá nhân" });
  await expect(sheet.getByRole("link")).toHaveText([/Hồ sơ và người thân/, /Bảo mật/, /Về trang chủ/]);
  await expect(sheet.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
  await page.waitForTimeout(400);
  if (shot) await page.screenshot({ path: `${shot}/tb-2.png` });
  await sheet.getByRole("button", { name: "Đóng" }).click();
  await expect(invoices).toHaveAttribute("data-active", "true");
  await nav.getByRole("link", { name: "Lịch hẹn" }).click();
  await expect(page.getByRole("link", { name: "Đặt lịch" })).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(400);
  if (shot) await page.screenshot({ path: `${shot}/tb-3.png` });

  // Trang công khai: thanh chung, nút Đặt lịch cũng nằm gọn trong thanh.
  await page.goto("/chuyen-khoa");
  const main = page.locator("nav.public-bottom-nav");
  await expect(main.locator(".public-bottom-nav__item")).toHaveText(["Trang chủ", "Dịch vụ", "Đặt lịch", "Lịch hẹn", "Tài khoản"]);
  const top = (await main.boundingBox())!.y;
  for (const item of await main.locator(".public-bottom-nav__item > span").all()) expect((await item.boundingBox())!.y).toBeGreaterThanOrEqual(top);
  if (shot) await page.screenshot({ path: `${shot}/tb-4.png` });
});
