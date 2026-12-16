import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(readFileSync("e2e/fixtures/bootstrap.json", "utf8"));
const refreshContent = (page: Page) => page.evaluate(() => {
  window.dispatchEvent(new StorageEvent("storage", { key: "hospital-booking:public-content-updated", newValue: String(Date.now()) }));
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`trang chủ: lối vào dịch vụ và section không tràn ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    const hero = page.locator("section[aria-labelledby='home-title']");
    const paths = page.getByRole("navigation", { name: "Chọn cách tìm dịch vụ" });
    await expect(paths.getByRole("link")).toHaveCount(3);
    await expect(hero.getByRole("searchbox")).toBeVisible();
    const input = await hero.getByRole("searchbox").boundingBox();
    expect(input!.width).toBeGreaterThanOrEqual(width < 640 ? width - 40 : 280);
    if (width < 1024) {
      const nav = await paths.boundingBox();
      const banner = await page.getByRole("region", { name: "Thông tin nổi bật" }).boundingBox();
      expect(nav!.y + nav!.height).toBeLessThanOrEqual(banner!.y);
    }
    const sections = await page.locator("#chuyen-khoa, #bac-si, #goi-kham, #quy-trinh").evaluateAll(elements => elements.map(el => ({ id: el.id, y: el.getBoundingClientRect().top })));
    expect(sections.map(item => item.id)).toEqual(["chuyen-khoa", "bac-si", "goi-kham", "quy-trinh"]);
    expect(sections.every((item, index) => index === 0 || item.y > sections[index - 1].y)).toBe(true);
    await expect(page.locator("#quy-trinh ol > li")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("trang chủ: cấu hình quản trị, banner rỗng và nhãn nổi bật đúng dữ liệu", async ({ page }) => {
  const updated = structuredClone(fixture);
  updated.data.banners = [];
  updated.data.homeConfig.sections.serviceHub.enabled = false;
  updated.data.homeConfig.sections.doctors.enabled = false;
  updated.data.homeConfig.sections.packages.limit = 1;
  updated.data.packages = updated.data.packages.map((item: object) => ({ ...item, isPopular: false }));
  await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await refreshContent(page);
  await expect(page.getByRole("navigation", { name: "Chọn cách tìm dịch vụ" })).toHaveCount(0);
  await expect(page.locator("#quy-trinh, #bac-si")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Thông tin nổi bật" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Thông tin rõ ràng cho từng lựa chọn" })).toBeVisible();
  await expect(page.locator("#goi-kham article")).toHaveCount(1);
  await expect(page.locator("#goi-kham").getByText("Nổi bật", { exact: true })).toHaveCount(0);
});

test("trang chủ: lỗi cập nhật có thử lại, giữ nội dung đã tải và phục hồi tại chỗ", async ({ page }) => {
  let failing = true;
  await page.route("**/api/v1/public/bootstrap?*", route => failing
    ? route.fulfill({ status: 503, json: { success: false, message: "Tạm gián đoạn" } })
    : route.fulfill({ json: fixture }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await refreshContent(page);
  await expect(page.getByRole("button", { name: "Thử lại", exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#chuyen-khoa")).toBeVisible();
  failing = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("button", { name: "Thử lại", exact: true })).toHaveCount(0);
  await expect(page.locator("#chuyen-khoa")).toBeVisible();
});
