import { devices, expect, test } from "@playwright/test";

const APK = /\/releases\/latest\/download\/DevKunCare\.apk$/;
const shot = (name: string) => `${process.env.SHOT_DIR}/${name}.png`;

test("máy tính: bấm Tải app Android thì hiện mã QR, đóng được", async ({ page }) => {
  await page.goto("/ho-tro");
  const button = page.locator("footer").getByRole("link", { name: "Tải app Android" });
  await expect(button).toHaveAttribute("href", APK);
  await button.scrollIntoViewIfNeeded();
  if (process.env.SHOT_DIR) await page.locator("footer").screenshot({ path: shot("tai-footer") });
  const dialog = page.getByRole("dialog", { name: "Tải app Android" });
  await page.waitForLoadState("networkidle");
  await button.click();
  await expect(dialog.getByRole("img", { name: "Mã QR tải app Android" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Tải tệp về máy này" })).toHaveAttribute("href", APK);
  if (process.env.SHOT_DIR) { await page.waitForTimeout(400); await page.screenshot({ path: shot("tai-qr") }); }
  await dialog.getByRole("button", { name: "Đóng" }).click();
  await expect(dialog).toHaveCount(0);
});

test("dải trên cùng: nút tải app thay số điện thoại, mở cùng khung mã QR", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ho-tro");
  await page.waitForLoadState("networkidle");
  const button = page.locator("a:not(footer a)", { hasText: "Tải app Android" });
  await expect(button).toBeVisible();
  await expect(page.getByRole("link", { name: "Hướng dẫn đặt lịch" }).first()).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(box.y).toBeLessThan(110);
  expect(box.height).toBeGreaterThanOrEqual(24);
  if (process.env.SHOT_DIR) await page.screenshot({ path: shot("dai-tai-app"), clip: { x: 0, y: 0, width: 1440, height: 220 } });
  await button.click();
  const dialog = page.getByRole("dialog", { name: "Tải app Android" });
  await expect(dialog.getByRole("img", { name: "Mã QR tải app Android" })).toBeVisible();
  if (process.env.SHOT_DIR) { await page.waitForTimeout(400); await page.screenshot({ path: shot("dai-tai-qr") }); }
  await dialog.getByRole("button", { name: "Đóng" }).click();
  await expect(dialog).toHaveCount(0);
});

for (const [name, userAgent, visible] of [["Android", devices["Pixel 7"].userAgent, true], ["iPhone", devices["iPhone 13"].userAgent, false]] as const) {
  test(`${name}: ${visible ? "bấm là tải và hiện ba bước cài" : "không hiện nút tải"}`, async ({ browser }) => {
    const context = await browser.newContext({ userAgent, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    // Không tải tệp thật khi kiểm thử.
    await context.route(APK, (route) => route.fulfill({ status: 200, headers: { "content-disposition": "attachment; filename=DevKunCare.apk" }, contentType: "application/vnd.android.package-archive", body: "apk" }));
    await page.goto("/ho-tro");
    await page.waitForLoadState("networkidle");
    const button = page.locator("footer").getByRole("link", { name: "Tải app Android" });
    await expect(button).toHaveCount(visible ? 1 : 0);
    if (visible) {
      const download = page.waitForEvent("download");
      await button.click();
      expect((await download).suggestedFilename()).toBe("DevKunCare.apk");
      await expect(page.locator("footer").getByText("Bấm Cài đặt, xong mở DevKunCare")).toBeVisible();
      if (process.env.SHOT_DIR) await page.screenshot({ path: shot("tai-android") });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await context.close();
  });
}
