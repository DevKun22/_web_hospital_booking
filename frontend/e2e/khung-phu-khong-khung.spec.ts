import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 60_000 });
// Trình duyệt thử mặc định ẩn thanh cuộn; cần thanh cuộn thật để thấy trang có bị xô ngang không.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

// Mở khung phủ: hiệu ứng phía sau dừng, trang không xô ngang, và chính khung đang mở vẫn hiện rõ (không bị dừng ở khung hình đầu).
const pageState = (page: Page) =>
  page.evaluate(() => ({
    frozen: document.documentElement.classList.contains("public-modal-open"),
    locked: getComputedStyle(document.body).overflow === "hidden",
    left: document.querySelector("header")!.getBoundingClientRect().left,
    width: document.querySelector("header")!.getBoundingClientRect().width,
  }));

const movingBehind = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((item) => item instanceof CSSAnimation && item.playState === "running" && !(item.effect as KeyframeEffect).target?.closest('[role="dialog"]')).length);

test("popup đăng nhập trên máy tính: nền dừng, trang đứng yên, Esc đóng và trả lại như cũ", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: { success: true, data: null } }));
  await page.goto("/");
  const opener = page.locator('header a[aria-haspopup="dialog"]');
  await expect(opener).toBeVisible();
  expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth)).toBeGreaterThan(0);
  const before = await pageState(page);
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Đăng nhập người khám" });
  await expect(dialog.getByLabel("Email")).toBeFocused();
  await expect(dialog).toHaveCSS("opacity", "1");
  expect(await pageState(page)).toEqual({ ...before, frozen: true, locked: true });
  // Nút Kun hiện sau cũng phải đứng yên; hiệu ứng xuất hiện một lần thì đợi nó chạy hết.
  await page.waitForTimeout(1500);
  await expect.poll(() => movingBehind(page)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(await pageState(page)).toEqual(before);
  await expect(opener).toBeFocused();
  expect(await movingBehind(page)).toBeGreaterThan(0);
});

test("menu trên điện thoại cũng dừng nền, mở xong đóng lại thì cuộn được", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: /menu/i }).first().click();
  const sheet = page.getByRole("dialog").first();
  await expect(sheet).toBeInViewport();
  await expect(sheet).toHaveCSS("transform", /none|matrix\(1, 0, 0, 1, 0, 0\)/);
  expect(await pageState(page)).toMatchObject({ frozen: true, locked: true });
  await sheet.getByRole("button", { name: "Đóng" }).click();
  await expect(sheet).toBeHidden();
  expect(await pageState(page)).toMatchObject({ frozen: false, locked: false });
});

test("khung tìm kiếm trên máy tính: lăn chuột thì trang phía sau đứng yên, nền tối vẫn sát thanh đầu trang", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: { success: true, data: null } }));
  await page.goto("/");
  await expect(page.locator('header a[aria-haspopup="dialog"]')).toBeVisible();
  const before = await pageState(page);
  await page.locator("header").getByRole("button", { name: /^Tìm bác sĩ/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Tìm kiếm" });
  await expect(dialog).toBeVisible();
  const gap = () =>
    page.evaluate(() => {
      const backdrop = document.getElementById("public-header-search")!.previousElementSibling!;
      return Math.round(backdrop.getBoundingClientRect().top - document.querySelector("header")!.getBoundingClientRect().bottom);
    });
  expect(Math.abs(await gap())).toBeLessThanOrEqual(1);
  // Lăn chuột cả ở nền tối lẫn trong khung.
  for (const [x, y] of [[60, 700], [720, 300]]) {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 700);
  }
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(Math.abs(await gap())).toBeLessThanOrEqual(1);
  expect(await pageState(page)).toEqual({ ...before, frozen: true, locked: true });
  await page.keyboard.press("Escape");
  expect(await pageState(page)).toEqual(before);
});
