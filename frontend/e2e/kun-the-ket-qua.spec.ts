import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const reply = (data: unknown) => ({ success: true, data });
const results = [
  { type: "doctors", title: "Bác sĩ phù hợp", total: 9, viewAll: { label: "Xem tất cả 9 bác sĩ Khoa Tim mạch", departmentId: "k1" }, items: [
    { type: "doctor", id: "bs-1", slug: "nguyen-van-an", fullName: "Nguyễn Văn An", title: "BS.CKI", departmentId: "k1", departmentName: "Khoa Tim mạch", experience: 12, expertise: ["Tăng huyết áp", "Rối loạn nhịp tim"], consultationFee: 200000, rating: { average: 4.8, count: 25 } },
    { type: "doctor", id: "bs-2", fullName: "Trần Bình", departmentId: "k1", departmentName: "Khoa Tim mạch", consultationFee: 150000, rating: null },
  ] },
  { type: "packages", title: "Gói khám", total: 1, items: [{ type: "package", id: "g1", slug: "goi-thu", name: "Gói khám thử nghiệm", departmentName: "Khoa Tim mạch", itemCount: 8, resultTime: "Trong ngày", supportsInsurance: true, finalPrice: 900000 }] },
  { type: "departments", title: "Chuyên khoa", total: 1, items: [{ type: "department", id: "k1", slug: "khoa-thu", name: "Khoa Tim mạch", description: "Khám và theo dõi tim mạch.", doctorCount: 4, packageCount: 2, minFee: 150000, rating: { average: 4.6, count: 40 } }] },
  { type: "articles", title: "Bài viết mới nhất", total: 5, items: [{ type: "article", id: "b1", slug: "bai-thu", name: "Bài viết thử nghiệm", category: "Dinh dưỡng", publishedAt: "2026-12-20", reviewerName: "BS. Thử Nghiệm" }] },
];

for (const width of [390, 1280]) {
  test(`thẻ của Kun hiện đủ thông tin, bỏ dòng thiếu ở ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1500 });
    const sent: Array<{ action?: { type?: string; payload?: unknown } }> = [];
    await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: reply(null) }));
    await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: reply({ isActive: true, value: { faqEnabled: true } }) }));
    await page.route("**/api/v1/chatbot/message", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: reply({ sessionId: "kun-the", reply: "Đây là các mục phù hợp.", state: "IDLE", source: "SYSTEM", results: sent.length === 1 ? results : [] }) });
    });
    await page.goto("/");
    await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
    const dialog = page.getByRole("dialog");
    const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
    await expect(input).toBeEnabled();
    await input.fill("Cho tôi xem các mục");
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();

    const full = dialog.getByRole("article").filter({ hasText: "Nguyễn Văn An" });
    await expect(full).toContainText("4,8 sao (25 đánh giá)");
    await expect(full).toContainText("12 năm kinh nghiệm · Khoa Tim mạch");
    await expect(full.getByRole("link", { name: /^Xem hồ sơ/ })).toHaveAttribute("href", "/bac-si/nguyen-van-an");
    const partial = dialog.getByRole("article").filter({ hasText: "Trần Bình" });
    await expect(partial).not.toContainText(/đánh giá|kinh nghiệm|undefined|null/);
    await expect(partial.getByRole("link", { name: /^Xem hồ sơ/ })).toHaveAttribute("href", "/bac-si/bs-2");
    await expect(dialog.getByText("8 hạng mục · Kết quả: Trong ngày · Hỗ trợ BHYT")).toBeVisible();
    await expect(dialog.getByText("4 bác sĩ · 2 gói khám")).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Xem tất cả 5 bài viết" })).toHaveAttribute("href", "/kien-thuc");
    await expect(dialog.getByRole("link", { name: "Xem tất cả 9 bác sĩ Khoa Tim mạch" })).toHaveAttribute("href", "/bac-si?departmentId=k1");
    await full.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("the-tren.png") });
    const article = dialog.getByRole("article").filter({ hasText: "Bài viết thử nghiệm" });
    await article.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("the-duoi.png") });
    await article.getByRole("button", { name: /^Tóm tắt/ }).click();
    await expect.poll(() => sent.at(-1)?.action).toMatchObject({ type: "SUMMARIZE_ARTICLE", payload: { articleSlug: "bai-thu" } });
  });
}
