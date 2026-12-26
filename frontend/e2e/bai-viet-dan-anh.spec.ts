import { expect, test, type Page } from "@playwright/test";

// Người viết dán hoặc kéo thả ảnh thẳng vào bài: khung chèn tự mở, ảnh tải lên ngay, chỉ còn ghi mô tả.
test.describe.configure({ timeout: 90_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function mock(page: Page) {
  const state = { uploads: 0, slow: false };
  await page.route("https://res.cloudinary.com/**", (route) => route.fulfill({ contentType: "image/png", body: Buffer.from(PIXEL, "base64") }));
  await page.route(/\/api\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Bác sĩ thử", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["article.view", "article.write"] });
    if (path === "/uploads/article-images") {
      state.uploads += 1;
      if (state.slow) await new Promise((resolve) => setTimeout(resolve, 3_000));
      return reply({ items: [{ id: `a${state.uploads}`, url: `https://res.cloudinary.com/demo/bai-${state.uploads}.png` }] });
    }
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return state;
}

/** Gửi đúng loại sự kiện trình duyệt phát khi người viết dán hoặc thả. */
const send = (page: Page, kind: "paste" | "drop", content: { image?: string; html?: string; text?: string }) =>
  page.getByRole("textbox", { name: "Nội dung bài viết" }).evaluate(
    (el, { kind, content, pixel }) => {
      const data = new DataTransfer();
      if (content.html) data.setData("text/html", content.html);
      if (content.text) data.setData("text/plain", content.text);
      if (content.image) data.items.add(new File([Uint8Array.from(atob(pixel), (c) => c.charCodeAt(0))], "anh", { type: content.image }));
      const box = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true };
      el.dispatchEvent(kind === "paste" ? new ClipboardEvent("paste", { ...init, clipboardData: data }) : new DragEvent("drop", { ...init, dataTransfer: data, clientX: box.left + 40, clientY: box.top + 30 }));
    },
    { kind, content, pixel: PIXEL },
  );

for (const width of [390, 1280]) {
  test(`dán và kéo thả ảnh vào bài viết ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const state = await mock(page);
    await page.goto("/dashboard/articles");
    await page.getByRole("button", { name: "Viết bài mới" }).click();
    const body = page.getByRole("textbox", { name: "Nội dung bài viết" });
    await body.click();
    await page.keyboard.type("Mở bài");

    // Mạng chậm thì ảnh vẫn hiện ngay từ máy, chỉ nút chèn phải đợi tải xong.
    state.slow = true;
    // "Sao chép hình ảnh" ở trang khác: có cả tệp ảnh lẫn thẻ ảnh trỏ về trang đó.
    await send(page, "paste", { image: "image/png", html: '<img src="https://trang-khac.vn/a.jpg">' });
    const panel = page.getByRole("group", { name: "Chèn ảnh" });
    const alt = panel.getByLabel("Mô tả ảnh");
    await expect(alt).toBeFocused();
    await expect(panel.locator('img[src^="blob:"]')).toBeVisible({ timeout: 1_500 });
    await expect(panel.getByText(/Đang tải ảnh lên/)).toBeVisible();
    await expect(panel.getByRole("button", { name: "Chèn vào bài" })).toBeDisabled();
    await alt.fill("Người tập thể dục buổi sáng");
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/dan-anh-${width}.png` });
    state.slow = false;
    await panel.getByRole("button", { name: "Chèn vào bài" }).click();
    await expect(body.locator('img[src="https://res.cloudinary.com/demo/bai-1.png"]')).toHaveAttribute("alt", "Người tập thể dục buổi sáng");
    await expect(body.getByText("Mở bài")).toBeVisible();
    expect(state.uploads).toBe(1);

    await send(page, "drop", { image: "image/webp" });
    await alt.fill("Ảnh kéo từ máy");
    await panel.getByRole("button", { name: "Chèn vào bài" }).click();
    await expect(body.getByRole("img", { name: "Ảnh kéo từ máy" })).toBeAttached();
    expect(state.uploads).toBe(2);

    // Sai loại ảnh thì nói rõ và không tải lên.
    await send(page, "paste", { image: "image/gif" });
    await expect(panel.getByText("Chỉ nhận ảnh JPG, PNG hoặc WEBP.")).toBeVisible();
    await panel.getByRole("button", { name: "Hủy" }).click();
    expect(state.uploads).toBe(2);

    // Có chữ lẫn ảnh thì chỉ dán chữ và báo số ảnh bị bỏ.
    await body.getByText("Mở bài").click();
    await send(page, "paste", { html: '<p>Đoạn chép</p><img src="https://trang-khac.vn/b.jpg">', text: "Đoạn chép" });
    await expect(body.getByText(/Đoạn chép/)).toBeVisible();
    await expect(page.getByText(/bỏ 1 ảnh vì còn nằm ở trang khác/)).toBeVisible();
    await expect(body.locator('img[src*="trang-khac"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}
