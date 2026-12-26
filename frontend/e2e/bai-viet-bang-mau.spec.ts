import { expect, test, type Page } from "@playwright/test";

// Người viết tạo bảng, đổi màu chữ, tô nền; bản xem trước (dùng chung phần hiển thị với trang công khai) và nội dung lưu đều đúng.
test.describe.configure({ timeout: 60_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };

async function mock(page: Page) {
  const state = { saved: "" };
  await page.route(/\/api\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Bác sĩ thử", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["article.view", "article.write"] });
    if (path === "/dashboard/articles" && req.method() === "POST") {
      state.saved = (req.postDataJSON() as { content: string }).content;
      return route.fulfill({ status: 400, json: { success: false, message: "Chỉ thử" }, headers: CORS });
    }
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return state;
}

for (const width of [390, 1280]) {
  test(`bảng, màu chữ và tô nền ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const state = await mock(page);
    await page.goto("/dashboard/articles");
    await page.getByRole("button", { name: "Viết bài mới" }).click();
    await page.getByLabel("Tiêu đề bài viết").fill("Tập thể dục mùa lạnh");
    const body = page.getByRole("textbox", { name: "Nội dung bài viết" });
    const tools = page.getByRole("toolbar", { name: "Định dạng bài viết" });
    await body.click();
    await page.keyboard.type("Tập quá sức ");
    // Chọn màu rồi gõ tiếp thì chữ mới có màu; chọn chữ có sẵn thì đổi màu chữ đó.
    await tools.getByRole("button", { name: "Màu chữ" }).click();
    await page.getByRole("group", { name: "Chọn màu chữ" }).getByRole("button", { name: "Đỏ" }).click();
    await page.keyboard.type("dễ chấn thương");
    await page.keyboard.press("Shift+Home");
    await tools.getByRole("button", { name: "Tô nền" }).click();
    await page.getByRole("group", { name: "Chọn màu nền" }).getByRole("button", { name: "Vàng" }).click();
    await page.keyboard.press("End");
    // Máy bấm nhanh hơn người: đợi trình soạn nhận con trỏ mới rồi mới Enter, kẻo Enter thay luôn phần chữ đang chọn.
    await expect.poll(() => body.evaluate((el) => (el as unknown as { editor: { state: { selection: { empty: boolean } } } }).editor.state.selection.empty)).toBe(true);
    await page.keyboard.press("Enter");

    await tools.getByRole("button", { name: "Bảng" }).click();
    for (const text of ["Tiêu chí", "Buổi sáng", "Buổi tối", "Nhiệt độ", "Lạnh, dễ co cơ", "Ấm hơn, cơ linh hoạt"]) {
      await page.keyboard.type(text);
      await page.keyboard.press("Tab");
    }
    const bar = page.getByRole("group", { name: "Sửa bảng" });
    await bar.getByRole("button", { name: "+ Cột" }).click();
    await expect(body.locator("tr").first().locator("th, td")).toHaveCount(4);
    // Xóa đúng cột đang đặt con trỏ: sang cột vừa thêm rồi mới xóa.
    await page.keyboard.press("Tab");
    await bar.getByRole("button", { name: "Xóa cột" }).click();
    await expect(body.locator("tr").first()).toHaveText("Tiêu chíBuổi sángBuổi tối");
    await bar.getByRole("button", { name: "+ Hàng" }).click();
    await expect(body.locator("tr")).toHaveCount(4);
    await bar.getByRole("button", { name: "Xóa hàng" }).click();
    await expect(body.locator("tr")).toHaveCount(3);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/bang-soan-${width}.png` });

    // Con trỏ ra khỏi bảng thì hàng nút sửa bảng ẩn đi. Bảng chép từ trang khác vẫn là bảng.
    await body.locator("p").last().click();
    await expect(bar).toBeHidden();
    await body.evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text/html", "<table><tr><td>Nhóm</td><td>Lời khuyên</td></tr><tr><td style='color:red'>Người lớn tuổi</td><td>Tập sau 8 giờ</td></tr></table>");
      data.setData("text/plain", "Nhóm Lời khuyên");
      el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    });
    await expect(body.locator("table")).toHaveCount(2);

    await page.getByRole("button", { name: "Xem trước" }).click();
    const frame = page.frameLocator('iframe[title="Bản xem trước bài viết"]');
    await expect(frame.locator("table").first().getByRole("columnheader")).toHaveText(["Tiêu chí", "Buổi sáng", "Buổi tối"]);
    await expect(frame.locator("table").nth(1).getByRole("columnheader")).toHaveText(["Nhóm", "Lời khuyên"]);
    await expect(frame.locator(".bai-c-do")).toHaveText("dễ chấn thương");
    await expect(frame.locator("mark.bai-n-vang").first()).toBeVisible();
    // Bảng rộng cuộn trong khung của nó, trang không bị kéo ngang.
    expect(await frame.locator("html").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/bang-xem-${width}.png` });

    await page.getByRole("button", { name: "Lưu bản nháp" }).click();
    await expect.poll(() => state.saved).toMatch(/\| Tiêu chí +\| Buổi sáng +\| Buổi tối +\|/);
    expect(state.saved).toMatch(/\| Nhóm +\| Lời khuyên +\|/);
    expect(state.saved).toContain("<c-do>");
    expect(state.saved).toContain("<n-vang>");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}
