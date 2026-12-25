import { expect, test } from "@playwright/test";

const NOTICE = "Đồ án tốt nghiệp, không phải cơ sở khám thật.";

for (const [name, viewport] of [["máy tính", { width: 1366, height: 800 }], ["điện thoại", { width: 375, height: 812 }]] as const) {
  test(`dải báo đồ án đóng một lần thì không hiện lại, chân trang luôn còn (${name})`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => { if (message.type() === "error" && /hydrat|did not match/i.test(message.text())) problems.push(message.text()); });
    await page.setViewportSize(viewport);
    await page.goto("/");
    const bar = page.getByRole("complementary", { name: "Thông báo đồ án" });
    await expect(bar).toContainText(NOTICE);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath("dau-trang.png"), caret: "initial" });

    await bar.getByRole("button", { name: "Đóng thông báo đồ án" }).click();
    await expect(bar).toBeHidden();
    await page.reload();
    await expect(page.locator("footer")).toContainText(NOTICE);
    await expect(bar).toBeHidden();
    // Trang khác dùng khung chung cũng nhớ lựa chọn này.
    await page.goto("/bac-si");
    await expect(page.locator("footer")).toContainText(NOTICE);
    await expect(bar).toBeHidden();
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath("chan-trang.png"), caret: "initial" });
    expect(problems).toEqual([]);
  });
}
