import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Trang Trợ lý Kun: từ một câu bị chê tới câu trả lời được duyệt, và dùng lại bản cũ.

const user = { id: "p1", fullName: "Nguyễn Thử Nghiệm", phone: "0900000001", role: "PATIENT" };
const log = (id: string, message: string, extra: object = {}) => ({
  id, sessionId: "s1", message, response: `Trả lời cho: ${message}`, intent: null, feedback: null, feedbackReason: null, noInformation: false,
  cause: null, resolution: null, resolvedAt: null, createdAt: "2026-12-26T02:00:00.000Z", user, ...extra,
});
const logs = [
  log("l1", "chào Kun"), log("l2", "khám tổng quát giá bao nhiêu"), log("l3", "phòng khám ở đâu"),
  log("l4", "có chỗ đậu xe không", { cause: "MISSING_INFO", feedback: "NOT_HELPFUL", feedbackReason: "MISSING_INFO", sources: [{ id: "c1", sourceType: "SITE", title: "Thông tin liên hệ" }] }),
];
const content = { question: "Có chỗ đậu xe không?", answer: "Có bãi xe trong sân", category: "general", keywords: ["gửi xe"], isMedical: false };

async function mock(page: Page, me: { role: string; permissions: string[] }, faq: object) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/.*)$/, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    const method = route.request().method();
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" } });
    if (method === "OPTIONS") return route.fallback();
    if (method !== "GET") {
      calls.push({ method, path, body: route.request().postDataJSON() });
      return reply(path.endsWith("/resolution") ? { count: 2 } : {});
    }
    if (path.endsWith("/me")) return reply({ id: "operator", fullName: "Nhân sự thử nghiệm", ...me });
    if (path === "/dashboard/chatbot/logs") return reply({ items: [logs[3]], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }, counts: { todo: 1, disliked: 1, no_information: 0, ai_error: 0, rule: 0, resolved: 0, all: 4 }, rating: { helpful: 8, notHelpful: 1 } });
    if (path === "/dashboard/chatbot/sessions/s1") return reply({ id: "s1", isActive: false, createdAt: logs[0].createdAt, user, logs });
    if (path === "/dashboard/chatbot/knowledge") return reply({ total: 3, embedded: 3, embeddingConfigured: true, embeddingModel: "m", lastUpdatedAt: "2026-12-26T02:00:00.000Z", byType: { FAQ: { sources: 2, chunks: 2 }, LEGAL: { sources: 1, chunks: 1 } } });
    if (path === "/dashboard/chatbot/settings") return reply({ id: "c", key: "chatbot", isActive: true, value: { aiEnabled: true, faqEnabled: true, fallbackEnabled: true, model: "gemini-flash-lite-latest", maxSuggestedActions: 4, sessionExpiresDays: 7 } });
    if (path.endsWith("/versions")) return reply({ disliked: 2, items: [
      { id: "v2", approvedByName: "Quản trị B", approvedAt: "2026-12-26T03:00:00.000Z", restored: false, current: true, content },
      { id: "v1", approvedByName: null, approvedAt: "2026-12-01T03:00:00.000Z", restored: false, current: false, first: true, content: { ...content, answer: "Bản đầu tiên" } },
    ] });
    if (path === "/dashboard/faqs" || path === "/dashboard/faqs/for-doctor") return reply({ items: [faq] });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return calls;
}

const shot = (page: Page, name: string) => (process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) : undefined);
const admin = { role: "ADMIN", permissions: ["chatbot.view", "chatbot.config", "content.manage", "settings.view", "settings.edit", "article.publish", "article.write"] };
const faq = { id: "f1", ...content, order: 0, isActive: true, showOnWeb: true, useInChatbot: true, approvedAt: "2026-12-01T03:00:00.000Z", createdAt: "2026-12-01T03:00:00.000Z", updatedAt: "2026-12-01T03:00:00.000Z",
  pending: { ...content, answer: "Có bãi xe trong sân, miễn phí", submittedAt: "2026-12-26T04:00:00.000Z", submittedById: "u2", submittedByName: "Lễ tân A" } };

test("câu bị chê: đọc được cả cuộc trò chuyện, soạn câu trả lời thì câu chuyển sang đã xử lý", async ({ page }) => {
  const calls = await mock(page, admin, faq);
  await page.goto("/dashboard/chatbot");
  await expect(page.getByText("Người dùng khen 8 câu, chê 1 câu")).toBeVisible();
  await shot(page, "kun-1-hoi-thoai");
  await page.getByRole("cell", { name: "có chỗ đậu xe không" }).click();
  const pane = page.getByRole("dialog");
  await expect(pane.getByText(/Người dùng đã chê: "Thiếu thông tin"/)).toBeVisible();
  await expect(pane.getByText("chào Kun", { exact: true })).toHaveCount(0);
  await pane.getByRole("button", { name: "Xem cả 4 câu" }).click();
  await expect(pane.getByText("chào Kun", { exact: true })).toBeVisible();
  await expect(pane.getByRole("link", { name: "Sửa ở Cài đặt trang" })).toBeVisible();
  await shot(page, "kun-2-cau-bi-che");
  await pane.getByRole("button", { name: "Soạn câu trả lời" }).click();
  await expect(page.locator("#faq-question")).toHaveValue("có chỗ đậu xe không");
  await page.locator("#faq-answer").fill("Có bãi xe trong sân.");
  await shot(page, "kun-3-soan");
  await page.getByRole("button", { name: "Lưu, chờ duyệt" }).click();
  await expect.poll(() => calls.map((call) => `${call.method} ${call.path}`)).toEqual(["POST /dashboard/faqs", "PATCH /dashboard/chatbot/logs/l4/resolution"]);
  expect(calls[0].body).toMatchObject({ logId: "l4", answer: "Có bãi xe trong sân." });
});

test("kho tri thức và cài đặt nằm cùng trang, mỗi nguồn dẫn tới nơi sửa", async ({ page }) => {
  const calls = await mock(page, admin, faq);
  await page.goto("/dashboard/chatbot?tab=knowledge");
  await expect(page.getByRole("row", { name: /Điều khoản và chính sách/ }).getByRole("link")).toHaveAttribute("href", "/dashboard/legal");
  await shot(page, "kun-4-kho-tri-thuc");
  await page.getByRole("tab", { name: "Cài đặt" }).click();
  await expect(page.getByText("Tắt thì nút Kun biến mất trên web và app.")).toBeVisible();
  await shot(page, "kun-5-cai-dat");
  await page.getByRole("button", { name: "Khôi phục trước đó" }).click();
  await page.getByRole("button", { name: "Khôi phục", exact: true }).click();
  await expect.poll(() => calls.map((call) => call.path)).toEqual(["/dashboard/chatbot/settings/undo"]);
});

test("duyệt câu hỏi đáp: thấy đúng phần đổi, duyệt đúng bản đã đọc, dùng lại được bản cũ", async ({ page }) => {
  const calls = await mock(page, admin, faq);
  await page.goto("/dashboard/site-settings?tab=faqs");
  await page.getByRole("option", { name: /Có chỗ đậu xe không/ }).click();
  const review = page.getByRole("region", { name: "Bản chờ duyệt" });
  await expect(review.getByText("Có bãi xe trong sân, miễn phí")).toBeVisible();
  await expect(review.getByText("Từ khóa")).toHaveCount(0);
  await shot(page, "kun-6-duyet");
  await review.getByRole("button", { name: "Duyệt", exact: true }).click();
  await expect.poll(() => calls.at(-1)).toEqual({ method: "POST", path: "/dashboard/faqs/f1/approve", body: { submittedAt: "2026-12-26T04:00:00.000Z" } });

  await page.getByRole("option", { name: /Có chỗ đậu xe không/ }).click();
  await page.getByRole("tab", { name: "Lịch sử" }).click();
  await expect(page.getByText("Đang dùng · bị chê 2 lần")).toBeVisible();
  await shot(page, "kun-7-lich-su");
  await page.getByRole("dialog").getByRole("button", { name: "Dùng lại" }).click();
  await page.getByRole("button", { name: "Dùng lại" }).last().click();
  await expect.poll(() => calls.at(-1)).toEqual({ method: "POST", path: "/dashboard/faqs/f1/restore", body: { versionId: "v1" } });
});

test("câu về bệnh: quản trị không thấy nút duyệt, bác sĩ duyệt ở mục Kiến thức sức khỏe", async ({ page }) => {
  const medical = { ...faq, isMedical: true };
  const calls = await mock(page, { role: "DOCTOR", permissions: ["article.review", "article.write"] }, medical);
  await page.goto("/dashboard/articles");
  await page.getByRole("button", { name: /Có chỗ đậu xe không/ }).click();
  await page.getByRole("button", { name: "Trả lại" }).click();
  await expect(page.getByRole("button", { name: "Gửi trả lại" })).toBeDisabled();
  await page.getByLabel(/Cần sửa gì/).fill("Ghi rõ giờ mở cửa bãi xe");
  await shot(page, "kun-8-bac-si");
  await page.getByRole("button", { name: "Gửi trả lại" }).click();
  await expect.poll(() => calls.at(-1)?.body).toEqual({ submittedAt: "2026-12-26T04:00:00.000Z", reason: "Ghi rõ giờ mở cửa bãi xe" });

  await page.unrouteAll();
  await mock(page, admin, medical);
  await page.goto("/dashboard/site-settings?tab=faqs");
  await page.getByRole("option", { name: /Có chỗ đậu xe không/ }).click();
  await expect(page.getByText(/đang chờ bác sĩ duyệt/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Duyệt", exact: true })).toHaveCount(0);
});

test("người dùng chê câu trả lời thì chọn được lý do, bấm lại thì bỏ đánh giá", async ({ page }) => {
  const sent: unknown[] = [];
  const json = (data: unknown) => ({ json: { success: true, data } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill(json(null)));
  await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill(json({ isActive: true, value: { faqEnabled: true } })));
  await page.route("**/api/v1/chatbot/message", (route) => route.fulfill(json({ sessionId: "s1", messageId: "m1", reply: "Kun trả lời.", state: "IDLE", source: "SYSTEM" })));
  await page.route("**/api/v1/chatbot/feedback", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill(json(null));
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
  await expect(input).toBeEnabled();
  await input.fill("có chỗ đậu xe không");
  await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
  const dislike = dialog.getByRole("button", { name: "Câu trả lời chưa đúng" });
  await dislike.click();
  await expect(dislike).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator("time")).toHaveCount(2);
  await shot(page, "kun-9-ly-do");
  await dialog.getByRole("button", { name: "Thiếu thông tin" }).click();
  await expect(dialog.getByText("Cảm ơn Quý khách.")).toBeVisible();
  await dislike.click();
  await expect(dislike).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.getByRole("button", { name: "Thiếu thông tin" })).toHaveCount(0);
  // Khen thì hai nút nhường chỗ cho lời cảm ơn, không bỏ hay đổi được nữa.
  await dialog.getByRole("button", { name: "Câu trả lời hữu ích" }).click();
  await expect(dialog.getByText("Cảm ơn Quý khách.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Câu trả lời (hữu ích|chưa đúng)$/ })).toHaveCount(0);
  await shot(page, "kun-10-da-khen");
  expect(sent).toEqual([
    { sessionId: "s1", messageId: "m1", value: "NOT_HELPFUL" },
    { sessionId: "s1", messageId: "m1", value: "NOT_HELPFUL", reason: "MISSING_INFO" },
    { sessionId: "s1", messageId: "m1", value: null },
    { sessionId: "s1", messageId: "m1", value: "HELPFUL" },
  ]);
});
