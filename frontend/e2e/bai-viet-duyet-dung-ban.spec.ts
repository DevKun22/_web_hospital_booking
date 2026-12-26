import { expect, test } from "@playwright/test";

// Người viết sửa bài trong lúc bác sĩ đang đọc: không duyệt được bản cũ, hộp soạn mở ngay bản mới để đọc lại.
test.describe.configure({ timeout: 90_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const base = {
  id: "a1", slug: "tap-the-duc", title: "Tập thể dục mùa lạnh", summary: "Tóm tắt", category: null, coverImage: null, authorId: "u2", authorName: "Người viết",
  reviewerName: null, reviewedAt: null, status: "DRAFT", publishedAt: null, department: null, departmentId: null, createdAt: "2026-12-26T01:00:00.000Z",
};
const oldVersion = { ...base, content: "Nội dung bác sĩ đang đọc.", updatedAt: "2026-12-26T02:00:00.000Z" };
const newVersion = { ...base, content: "Nội dung người viết vừa sửa.", updatedAt: "2026-12-26T03:00:00.000Z" };

test("duyệt bản đã cũ thì báo và mở bản mới, duyệt lại được", async ({ page }) => {
  let current = oldVersion;
  await page.route(/\/api\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Bác sĩ thử", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["article.view", "article.write", "article.review"] });
    if (path === "/dashboard/articles/a1/review") {
      if (req.postDataJSON().updatedAt !== current.updatedAt) return route.fulfill({ status: 409, json: { success: false, code: "ARTICLE_CHANGED", message: "Bài vừa được sửa ở nơi khác. Vui lòng đọc lại bản mới rồi thực hiện lại." }, headers: CORS });
      return reply({ ...current, reviewerName: "Bác sĩ thử", reviewedAt: "2026-12-26T04:00:00.000Z", updatedAt: "2026-12-26T04:00:00.000Z" });
    }
    if (path === "/dashboard/articles/a1") return reply(current);
    if (path === "/dashboard/articles") return reply({ items: [current], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  await page.goto("/dashboard/articles");
  await page.getByText("Tập thể dục mùa lạnh").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Nội dung bác sĩ đang đọc.")).toBeVisible();

  current = newVersion;
  await dialog.getByRole("button", { name: "Duyệt nội dung" }).click();
  await expect(page.getByText("Bài vừa được sửa ở nơi khác").first()).toBeVisible();
  await expect(dialog.getByText("Nội dung người viết vừa sửa.")).toBeVisible();
  await expect(dialog.getByText("Nội dung bác sĩ đang đọc.")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Duyệt nội dung" }).click();
  await expect(dialog.getByText(/Đã được Bác sĩ thử duyệt/)).toBeVisible();
});
