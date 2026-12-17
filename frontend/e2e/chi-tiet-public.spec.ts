import { expect, test, type Page } from "@playwright/test";
import bootstrap from "./fixtures/bootstrap.json";

const watchKun = (page: Page) => page.evaluate(() => {
  window.addEventListener("public-chatbot:open", (event) => {
    document.body.dataset.kunAction = JSON.stringify((event as CustomEvent).detail);
  }, { once: true });
});

for (const [path, heading] of [
  ["bac-si", "Chưa tải được thông tin bác sĩ"],
  ["goi-kham", "Chưa tải được thông tin gói khám"],
  ["kien-thuc", "Chưa tải được bài viết"],
]) {
  test(`${path}: phân biệt lỗi tạm thời và dữ liệu không tồn tại`, async ({ page }) => {
    await page.goto(`/${path}/tam-gian-doan`);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
    await page.goto(`/${path}/khong-ton-tai`);
    await expect(page.getByRole("heading", { name: "Không tìm thấy trang" })).toBeVisible();
  });
}

test("gói khám: mobile xem được chi phí và vẫn đi đúng gói khi đặt lịch", async ({ page }) => {
  const item = bootstrap.data.packages[0];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/goi-kham/${item.slug}`);
  await page.getByText("Chi tiết chi phí và BHYT", { exact: true }).click();
  await expect(page.getByText("Chi phí hạng mục", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Phí dịch vụ", { exact: true }).filter({ visible: true })).toBeVisible();
  const link = page.getByRole("link", { name: "Chọn gói này", exact: true });
  const href = new URL((await link.getAttribute("href"))!, "http://localhost");
  expect(href.searchParams.get("packageId")).toBe(item.id);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await watchKun(page);
  await page.getByRole("button", { name: "Hỏi Kun về gói này" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-kun-action", /VIEW_PACKAGE/);
  expect(JSON.parse((await page.locator("body").getAttribute("data-kun-action"))!)).toMatchObject({ payload: { packageId: item.id } });
});

test("bài ngắn không chuyên khoa vẫn có CTA desktop và đo tiến độ trong thân bài", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.goto("/kien-thuc/chuan-bi-truoc-kham");
  const booking = page.getByRole("region", { name: "Đặt lịch khám" });
  await expect(booking.getByRole("link", { name: "Đặt lịch" })).toHaveAttribute("href", "/dat-lich");
  await expect(page.getByRole("navigation", { name: "Mục lục" })).toHaveCount(0);
  await expect(page.locator("#noi-dung-bai-viet")).toContainText("Nội dung kiểm thử bài viết.");
  await expect(page.locator("#noi-dung-bai-viet #related-title")).toHaveCount(0);
  await watchKun(page);
  await booking.getByRole("button", { name: "Hỏi Kun về bài này" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-kun-action", /ASK_QUESTION/);
  expect(JSON.parse((await page.locator("body").getAttribute("data-kun-action"))!)).toMatchObject({
    payload: { question: expect.stringContaining("Chuẩn bị trước buổi khám đầu tiên") },
  });
});
