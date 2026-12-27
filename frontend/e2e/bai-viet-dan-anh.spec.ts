import { expect, test, type Page } from "@playwright/test";

// Người viết dán hoặc kéo thả ảnh thẳng vào bài: ảnh nằm đúng chỗ con trỏ, tải lên ngầm, mô tả gõ ngay dưới ảnh.
test.describe.configure({ timeout: 90_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAeAAAAEOCAIAAADe+FMwAAAFQUlEQVR42u3CxRUYBBQEwF/21gTBHRKCs7i7Wx+0sYeZN5cnqurgy5NVdfDlQVUdfHmqqg6+PF1VB1+eqaqDL89W1cGX56rq4MvzVXXw5YWqOvjyYlUdfHmpqg6+vFxVB19eqaqDL69W1cGX16rq4MvrVXXw5Y2qOvjysKoOvjyqqoMvb1bVwZfHVXXw5a2qOvjydlUdfHmnqg6+vFtVB1/eq6qDL+9X1cGXD6rq4MuHVXXwpVV18OWjqjr48nFVHXz5pKoOvnxaVQdfPquqgy+fV9XBly+q6uDLl1V18OWrqjr48nVVHXz5pqoOvnxbVQdfvquqgy/fV9XBlx+q6uDLj1V18OWnqjr48nNVHXz5paoOvvxaVQdffquqgy+/V9XBlz+q6uDLn1V18OWvqjr48ndVHXz5p6oOvvxbVQdf/quqgy9PVNXBlyer6uDLg6o6+PJUVR18ebqqDr48U1UHX56tqoMvz1XVwZfnq+rgywtVdfDlxao6+PJSVR18ebmqDr68UlUHX16tqoMvr1XVwZfXq+rgyxtVdfDlYVUdfHlUVQdf3qyqgy+Pq+rgy1tVdfDl7ao6+PJOVR18ebeqDr68V1UHX96vqoMvH1TVwZcPq+rgS6vq4MtHVXXw5eOqOvjySVUdfPm0qg6+fFZVB18+r6qDL19U1cGXL6vq4MtXVXXw5euqOvjyTVUdfPm2qg6+fFdVB1++r6qDLz9U1cGXH6vq4MtPVXXw5eeqOvjyS1UdfPm1qg6+/FZVB19+r6qDL39U1cGXP6vq4MtfVXXw5e+qOvjyT1UdfPm3qg6+/FdVB1+eqKqDL09W1cGXB1V18OWpqjr48nRVHXx5pqoOvjxbVQdfnquqgy/PV9XBlxeq6uDLi1V18OWlqjr48nJVHXx5paoOvrxaVQdfXquqgy+vV9XBlzeq6uDLw6o6+PKoqg6+vFlVB18eV9XBl7eq6uDL21V18OWdqjr48m5VHXx5r6oOvrxfVQdfPqiqgy8fVtXBl1bVwZePqurgy8dVdfDlk6o6+PJpVR18+ayqDr58XlUHX76oqoMvX1bVwZevqurgy9dVdfDlm6o6+PJtVR18+a6qDr58X1UHX36oqoMvP1bVwZefqurgy89VdfDll6o6+PJrVR18+a2qDr78XlUHX/6oqoMvf1bVwZe/qurgy99VdfDln6o6+PJvVR18+a+qDr48UVUHX56sqoMvD6rq4MtTVXXw5emqOvjyTFUdfHm2qg6+PFdVB1+er6qDLy9U1cGXF6vq4MtLVXXw5eWqOvjySlUdfHm1qg6+vFZVB19er6qDL29U1cGXh1V18OVRVR18ebOqDr48rqqDL29V1cGXt6vq4Ms7VXXw5d2qOvjyXlUdfHm/qg6+fFBVB18+rKqDL62qgy8fVdXBl4+r6uDLJ1V18OXTqjr48llVHXz5vKoOvnxRVQdfvqyqgy9fVdXBl6+r6uDLN1V18OXbqjr48l1VHXz5vqoOvvxQVQdffqyqgy8/VdXBl5+r6uDLL1V18OXXqjr48ltVHXz5vaoOvvxRVQdf/qyqgy9/VdXBl7+r6uDLP1V18OXfqjr48l9VHXx5oqoOvjxZVQdfHlTVwZenqurgy9NVdfDlmao6+PJsVR18ea6qDr48X1UHX16oqoMvL1bVwZeXqurgy8tVdfDllao6+PJqVR18ea2qDr68XlUHX96oqoMvD6vq4Mujqjr48mZVHXx5XFUHX96qqoMvb1fVwZd3qurgy7tVdfDlvao6+PJ+VR18+aCqDr58WFUH/w8I+EUhQJWAMQAAAABJRU5ErkJggg==";

async function mock(page: Page) {
  const state = { uploads: 0, slow: false, fail: false, saved: "" };
  await page.route("https://res.cloudinary.com/**", (route) => route.fulfill({ contentType: "image/png", body: Buffer.from(PIXEL, "base64") }));
  await page.route(/\/api\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Bác sĩ thử", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["article.view", "article.write"] });
    if (path === "/uploads/article-images") {
      if (state.fail) return route.fulfill({ status: 500, json: { success: false, message: "Kho ảnh đang bận" }, headers: CORS });
      state.uploads += 1;
      if (state.slow) await new Promise((resolve) => setTimeout(resolve, 3_000));
      return reply({ items: [{ id: `a${state.uploads}`, url: `https://res.cloudinary.com/demo/bai-${state.uploads}.png` }] });
    }
    if (path === "/dashboard/articles" && req.method() === "POST") {
      state.saved = (req.postDataJSON() as { content: string }).content;
      return route.fulfill({ status: 400, json: { success: false, message: "Chỉ thử" }, headers: CORS });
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
    await page.getByLabel("Tiêu đề bài viết").fill("Tập thể dục mùa lạnh");
    await body.click();
    await page.keyboard.type("Đoạn mở bài");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Đoạn kết bài");
    // Con trỏ ở cuối đoạn đầu, giữa bài.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("End");
    const order = () =>
      body.evaluate((el) => {
        const items = Array.from(el.querySelectorAll("p, figure")).map((node) => (node.tagName === "FIGURE" ? `[${node.querySelector("img")!.alt}]` : node.textContent));
        return items.filter(Boolean);
      });
    const save = page.getByRole("button", { name: "Lưu bản nháp" });

    // Mạng chậm thì ảnh vẫn hiện ngay đúng chỗ, chỉ nút lưu phải đợi tải xong.
    state.slow = true;
    // "Sao chép hình ảnh" ở trang khác: có cả tệp ảnh lẫn thẻ ảnh trỏ về trang đó.
    await send(page, "paste", { image: "image/png", html: '<img src="https://trang-khac.vn/a.jpg">' });
    await expect(body.locator('img[src^="blob:"]')).toBeVisible({ timeout: 1_500 });
    expect(await order()).toEqual(["Đoạn mở bài", "[]", "Đoạn kết bài"]);
    await expect(body.getByText("Đang tải ảnh lên…")).toBeVisible();
    await expect(save).toBeDisabled();
    // Mô tả gõ được trong lúc đang tải, chữ không bị mất khi tải xong.
    const alt = body.getByLabel("Mô tả ảnh");
    await alt.click();
    await page.keyboard.type("Người tập ");
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/dan-anh-${width}.png` });
    await expect(body.locator('img[src="https://res.cloudinary.com/demo/bai-1.png"]')).toBeVisible();
    state.slow = false;
    await page.keyboard.type("buổi sáng");
    await expect(alt).toHaveValue("Người tập buổi sáng");
    await expect(save).toBeEnabled();
    expect(await order()).toEqual(["Đoạn mở bài", "[Người tập buổi sáng]", "Đoạn kết bài"]);
    expect(state.uploads).toBe(1);

    // Con trỏ giữa một đoạn thì ảnh tách đoạn đó ra. Hoàn tác một lần là gỡ đúng ảnh vừa dán.
    await body.getByText("Đoạn kết bài").click();
    // Ô soạn đặt lại con trỏ ngay sau khi nhận tiêu điểm; phím bấm trong lúc đó bị hủy nên đặt lại tới khi đúng chỗ.
    await expect(async () => {
      await page.keyboard.press("Home");
      for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => window.getSelection()?.anchorOffset)).toBe(5);
    }).toPass({ timeout: 10_000 });
    await send(page, "paste", { image: "image/webp" });
    await expect(body.locator('img[src="https://res.cloudinary.com/demo/bai-2.png"]')).toBeAttached();
    expect((await order()).map((text) => text!.trim())).toEqual(["Đoạn mở bài", "[Người tập buổi sáng]", "Đoạn", "[]", "kết bài"]);
    await expect(page.getByText("Còn 1 ảnh chưa có mô tả")).toBeVisible();
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/dan-anh-giua-${width}.png` });
    await page.keyboard.press("Control+z");
    expect(await order()).toEqual(["Đoạn mở bài", "[Người tập buổi sáng]", "Đoạn kết bài"]);

    // Thả ảnh thì ảnh vào chỗ thả (đầu bài), không phải chỗ con trỏ; nút Gỡ ảnh bỏ đúng ảnh đó.
    await send(page, "drop", { image: "image/webp" });
    await expect(body.locator('img[src="https://res.cloudinary.com/demo/bai-3.png"]')).toBeAttached();
    expect((await order()).indexOf("[]")).toBeLessThan((await order()).indexOf("[Người tập buổi sáng]"));
    await body.getByRole("button", { name: "Gỡ ảnh" }).first().click();
    await expect(body.locator("figure")).toHaveCount(1);
    expect(state.uploads).toBe(3);

    // Sai loại ảnh thì nói rõ và không tải lên.
    await send(page, "paste", { image: "image/gif" });
    await expect(page.getByText("Chỉ nhận ảnh JPG, PNG hoặc WEBP.")).toBeVisible();
    expect(state.uploads).toBe(3);

    // Tải lỗi thì gỡ ảnh khỏi bài và báo, không để ảnh hỏng nằm lại.
    state.fail = true;
    await send(page, "paste", { image: "image/png" });
    await expect(page.getByText(/Không tải được ảnh lên nên đã gỡ khỏi bài/)).toBeVisible();
    await expect(body.locator("figure")).toHaveCount(1);
    state.fail = false;

    // Có chữ lẫn ảnh thì chỉ dán chữ và báo số ảnh còn thiếu.
    await body.getByText("Đoạn kết bài").click();
    await send(page, "paste", { html: '<p>Đoạn chép</p><img src="https://trang-khac.vn/b.jpg">', text: "Đoạn chép" });
    await expect(body.getByText(/Đoạn chép/)).toBeVisible();
    await expect(page.getByText(/Còn 1 ảnh nằm ở trang khác/)).toBeVisible();
    await expect(body.locator('img[src*="trang-khac"]')).toHaveCount(0);

    // Bài lưu xuống giữ đúng thứ tự, địa chỉ ảnh trong kho và mô tả.
    await save.click();
    await expect.poll(() => state.saved).toContain("![Người tập buổi sáng](https://res.cloudinary.com/demo/bai-1.png)");
    expect(state.saved).not.toContain("blob:");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}
