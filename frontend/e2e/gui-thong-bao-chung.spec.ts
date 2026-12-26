import { expect, test, type Page } from "@playwright/test";

// Gửi thông báo chung: mất mạng rồi bấm lại không gửi trùng, và màn hình phân biệt hộp thư với điện thoại.
const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };

const campaign = (id: string, extra: object) => ({
  campaignId: id, title: `Thông báo ${id}`, body: "Nội dung thử", recipientCount: 1516, deliverySummary: {}, audience: "ALL_PATIENTS",
  scheduledAt: "2026-12-26T04:13:00.000Z", publishedAt: "2026-12-26T04:13:00.000Z", createdAt: "2026-12-26T04:13:00.000Z",
  cancelledAt: null, expiresAt: null, createdBy: null, ...extra,
});

async function mock(page: Page) {
  const sent: { campaignId: string; title: string }[] = [];
  await page.route(/\/api\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Quản trị thử", role: "ADMIN", phone: null, email: null, avatar: null, permissions: ["notification.broadcast"] });
    if (path === "/dashboard/notifications" && req.method() === "POST") {
      sent.push(req.postDataJSON());
      return sent.length === 1 ? route.abort("connectionreset") : reply({ recipientCount: 1516, deliveryCount: 3, publishedAt: "2026-12-26T04:13:00.000Z" });
    }
    if (path === "/dashboard/notifications") {
      return reply({ items: [
        campaign("A", { deliverySummary: { SENT: 2, PENDING: 1, CANCELLED: 4 } }),
        campaign("B", {}),
        campaign("C", { audience: "ALL_STAFF", recipientCount: 24 }),
      ] });
    }
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return sent;
}

for (const width of [390, 1280]) {
  test(`gửi thông báo chung ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const sent = await mock(page);
    await page.goto("/dashboard/notifications");
    await expect(page.getByText("2/3 máy")).toBeVisible();
    await expect(page.getByText("Chưa có máy nhận")).toBeVisible();
    await expect(page.getByText("Chỉ hộp thư")).toBeVisible();

    const compose = async () => {
      await page.getByRole("button", { name: "Soạn thông báo" }).click();
      await page.getByLabel("Tiêu đề").fill("Nghỉ lễ");
      await page.getByRole("textbox", { name: "Nội dung" }).fill("Cơ sở khám nghỉ lễ một ngày.");
    };
    const confirmSend = async () => {
      await page.getByRole("button", { name: "Xem lại trước khi gửi" }).click();
      await page.getByRole("button", { name: "Xác nhận gửi" }).click();
    };
    await compose();
    await confirmSend();
    await expect.poll(() => sent.length).toBe(1);
    // Phần đang soạn còn nguyên; bấm gửi lại dùng đúng mã cũ.
    await confirmSend();
    await expect(page.getByText("Đã vào hộp thư của 1.516 người. Đang báo tới 3 điện thoại.")).toBeVisible();
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/thong-bao-${width}.png` });
    expect(sent[1].campaignId).toBe(sent[0].campaignId);

    // Chủ động gửi thêm một thông báo giống hệt thì là lần gửi mới.
    await compose();
    await confirmSend();
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2].campaignId).not.toBe(sent[0].campaignId);
  });
}
