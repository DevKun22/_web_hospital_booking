import { devices, expect, test, type Browser } from "@playwright/test";

const ANDROID = devices["Pixel 7"].userAgent;

const openMenu = async (browser: Browser, userAgent: string, width = 390, height = 844) => {
  const context = await browser.newContext({ userAgent, viewport: { width, height } });
  const page = await context.newPage();
  await context.route(/DevKunCare\.apk$/, (route) => route.fulfill({ status: 200, headers: { "content-disposition": "attachment; filename=DevKunCare.apk" }, body: "apk" }));
  await page.goto("/ho-tro");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Mở menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  const shot = async (name: string) => {
    if (!process.env.SHOT_DIR) return;
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${process.env.SHOT_DIR}/menu-${name}.png` });
  };
  return { context, page, menu, shot };
};

test("menu điện thoại: không lặp lại mục đã có ở đầu trang và thanh dưới, đủ lối vào còn thiếu", async ({ browser }) => {
  const { context, page, menu, shot } = await openMenu(browser, ANDROID);
  for (const [name, href] of [["Quy trình đặt lịch", "/huong-dan/dat-lich"], ["Câu hỏi thường gặp", "/hoi-dap"], ["Hỗ trợ và liên hệ", "/ho-tro"]])
    await expect(menu.getByRole("link", { name })).toHaveAttribute("href", href);
  await expect(menu.getByRole("link", { name: "Hỗ trợ và liên hệ" })).toHaveAttribute("aria-current", "page");
  for (const name of [/Tìm kiếm/, /Tra cứu lịch hẹn/, /Đặt lịch khám/, /Chuyên khoa/]) await expect(menu.getByRole("link", { name })).toBeHidden();
  // Mô tả không bị cắt chữ, hai nút cuối cùng cỡ chữ.
  expect(await menu.locator(".truncate").evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth).map((node) => node.textContent))).toEqual([]);
  const sizes = await menu.locator("a[href^='tel:'], button:has-text('Hỏi Kun')").evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fontSize));
  expect(new Set(sizes).size).toBe(1);
  await shot("sang");

  const dark = menu.getByRole("switch", { name: "Nền tối" });
  await expect(dark).toHaveAttribute("aria-checked", "false");
  await dark.click();
  await expect(dark).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await shot("toi");

  const download = page.waitForEvent("download");
  await menu.getByRole("link", { name: /Tải app Android/ }).click();
  expect((await download).suggestedFilename()).toBe("DevKunCare.apk");
  await expect(menu.getByText("Tải xong, mở tệp để cài")).toBeVisible();

  await menu.getByRole("button", { name: "Hỏi Kun" }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("dialog").filter({ hasText: "Kun" })).toBeVisible();
  await context.close();
});

test("menu trong Zalo chuyển sang Chrome để tải app; iPhone không có dòng tải app; màn thấp vẫn cuộn tới nút cuối", async ({ browser }) => {
  const zalo = await openMenu(browser, `${ANDROID} Zalo android/24110100`, 360, 560);
  await expect(zalo.menu.getByRole("link", { name: /Tải app Android/ })).toHaveAttribute("href", /^intent:/);
  await zalo.menu.getByRole("button", { name: "Hỏi Kun" }).scrollIntoViewIfNeeded();
  await expect(zalo.menu.getByRole("button", { name: "Hỏi Kun" })).toBeInViewport();
  expect(await zalo.menu.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await zalo.shot("thap");
  await zalo.context.close();

  const iphone = await openMenu(browser, devices["iPhone 13"].userAgent);
  await expect(iphone.menu.getByRole("link", { name: "Câu hỏi thường gặp" })).toBeVisible();
  await expect(iphone.menu.getByRole("link", { name: /Tải app/ })).toHaveCount(0);
  await iphone.context.close();
});

test("máy tính bảng ngang không có thanh dưới: menu có đủ dịch vụ, lịch hẹn, đặt lịch", async ({ browser }) => {
  const { context, page, menu, shot } = await openMenu(browser, ANDROID, 1100, 900);
  await expect(page.getByRole("navigation", { name: "Điều hướng chính" }).filter({ visible: true })).toHaveCount(0);
  for (const name of ["Chuyên khoa", "Bác sĩ", "Gói khám", "Kiến thức", "Tra cứu lịch hẹn", "Đặt lịch khám"]) await expect(menu.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  await shot("bang");
  await context.close();
});
