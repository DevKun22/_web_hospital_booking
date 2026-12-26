import { expect, test, type Page } from "@playwright/test";

// Người viết và bác sĩ duyệt xem bài đúng như trang công khai trước khi lưu, không mất phần đang soạn.
test.describe.configure({ timeout: 90_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };

async function mock(page: Page) {
  const writes: string[] = [];
  await page.route(/\/api\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Bác sĩ thử", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["article.view", "article.write"] });
    if (path.startsWith("/dashboard/articles") && req.method() !== "GET") writes.push(path);
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return writes;
}

for (const width of [390, 1280]) {
  test(`xem trước bài viết ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await mock(page);
    await page.goto("/dashboard/articles");
    await page.getByRole("button", { name: "Viết bài mới" }).click();
    const dialog = page.getByRole("dialog", { name: "Viết bài mới" });
    await dialog.getByLabel("Tiêu đề bài viết").fill("Tập thể dục mùa lạnh");
    await dialog.getByLabel("Tóm tắt").fill("Chọn giờ tập hợp với sức khỏe của bạn.");
    const body = dialog.getByRole("textbox", { name: "Nội dung bài viết" });
    await body.click();
    await page.keyboard.type("Khởi động kỹ trước khi tập.");
    await page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "Mục lớn" }).click();
    await page.keyboard.type("Nên tập lúc nào");

    await dialog.getByRole("button", { name: "Xem trước" }).click();
    const frame = page.frameLocator('iframe[title="Bản xem trước bài viết"]');
    await expect(frame.getByRole("heading", { level: 1, name: "Tập thể dục mùa lạnh" })).toBeVisible();
    await expect(frame.getByRole("heading", { level: 2, name: "Nên tập lúc nào" })).toBeVisible();
    await expect(frame.getByText("Biên soạn: Bác sĩ thử")).toBeVisible();
    await expect(dialog.getByText("Bản xem trước, có phần chưa lưu")).toBeVisible();
    const innerWidth = () => frame.locator("body").evaluate(() => 0).then(() => page.locator("iframe").evaluate((el) => (el as HTMLIFrameElement).contentWindow!.innerWidth));
    // Trang nằm sát mép khung, không có viền trống lạ.
    expect(await page.locator("iframe").evaluate((el) => (el as HTMLIFrameElement).contentDocument!.querySelector("header")!.getBoundingClientRect().left)).toBe(0);
    const device = dialog.getByRole("group", { name: "Cỡ màn hình" });
    if (width === 390) {
      await expect(device).toBeHidden();
      expect(await innerWidth()).toBeLessThanOrEqual(390);
    } else {
      expect(await innerWidth()).toBe(1280);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/xem-truoc-may-tinh.png` });
      await device.getByRole("button", { name: "Điện thoại" }).click();
      await expect.poll(innerWidth).toBe(390);
    }
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/xem-truoc-${width}.png` });
    // Bấm liên kết trong bản xem trước không rời hộp soạn, quay lại thì chữ đang viết còn nguyên.
    await frame.getByRole("link", { name: "Trang chủ" }).click();
    await expect(page).toHaveURL(/\/dashboard\/articles$/);
    await dialog.getByRole("button", { name: "Soạn", exact: true }).click();
    await expect(body.getByText("Khởi động kỹ trước khi tập.")).toBeVisible();
    await expect(page.locator("iframe[title='Bản xem trước bài viết']")).toHaveCount(0);
    expect(writes).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}
