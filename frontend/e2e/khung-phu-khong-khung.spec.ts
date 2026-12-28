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

test("khung tìm kiếm trên máy tính: mở dưới nút kính lúp, cuộn trang thì tự ẩn và giữ từ đang gõ", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: { success: true, data: null } }));
  await page.route("**/search?*", (route) => route.fulfill({ json: { success: true, data: { items: [], totals: {}, source: "postgres" } } }));
  await page.goto("/");
  await expect(page.locator('header a[aria-haspopup="dialog"]')).toBeVisible();
  const before = await pageState(page);
  const button = page.locator("header").getByRole("button", { name: /^Tìm bác sĩ/ }).first();
  const dialog = page.getByRole("dialog", { name: "Tìm kiếm" });
  const input = dialog.getByRole("searchbox");
  await button.click();
  await expect(dialog).toBeVisible();
  await expect(button).toHaveAttribute("data-wide", "false"); // chỉ còn một ô để gõ
  await page.waitForTimeout(300);
  const [icon, panel] = await Promise.all([button.boundingBox(), dialog.boundingBox()]);
  expect(Math.abs(icon!.x + icon!.width - (panel!.x + panel!.width))).toBeLessThanOrEqual(2);
  expect(panel!.y - (icon!.y + icon!.height)).toBeLessThan(40);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/tim-moi-1440.png` });
  await input.fill("tim");
  // Nhích nhẹ chưa ẩn, cuộn thật mới ẩn; mở lại còn nguyên từ đang gõ.
  await page.mouse.move(60, 700);
  await page.mouse.wheel(0, 10);
  await page.waitForTimeout(300);
  await expect(dialog).toBeVisible();
  await page.mouse.wheel(0, 300);
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await button.click();
  await expect(input).toHaveValue("tim");
  // Tự đóng thì bắt đầu lại từ đầu.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(await pageState(page)).toEqual(before);
  await button.click();
  await expect(input).toHaveValue("");
});
