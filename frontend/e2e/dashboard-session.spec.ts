import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

async function mockDashboard(page: Page) {
  const state = { account: "A", meStatus: 200, refreshStatus: 200, actionStatus: 200, delayInbox: Promise.resolve() };
  const user = () => ({
    id: state.account,
    fullName: `Nhân sự ${state.account}`,
    role: "STAFF",
    permissions: ["inbox.view"],
  });
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard\/inbox)(?:\/|\?|$)/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const reply = (status: number, data?: unknown) => route.fulfill({
      status,
      json: status === 200 ? { success: true, data } : { success: false, message: status === 503 ? "Dịch vụ tạm thời gián đoạn" : "Phiên hết hạn" },
      headers: {
        "Access-Control-Allow-Origin": "http://localhost:3200",
        "Access-Control-Allow-Credentials": "true",
      },
    });
    if (path === "/auth/dashboard/me") return reply(state.account ? state.meStatus : 401, user());
    if (path === "/auth/dashboard/refresh") return reply(state.account ? state.refreshStatus : 401, user());
    if (path === "/auth/dashboard/logout") {
      state.account = "";
      return reply(200);
    }
    if (path === "/auth/dashboard/login") {
      return reply(200, { challengeId: "test", otpTarget: "b@example.test", otpExpiresIn: 420, resendAfterSeconds: 90 });
    }
    if (path === "/auth/dashboard/verify-otp") {
      state.account = "B";
      return reply(200, { user: user() });
    }
    if (path.endsWith("/unread-count")) return reply(200, { unreadCount: 1 });
    if (path.endsWith("/read-all")) return reply(state.actionStatus);
    await state.delayInbox;
    return reply(200, {
      items: [{
        id: state.account, title: `Tin riêng ${state.account}`, body: "Nội dung hộp thư",
        type: "SYSTEM_ANNOUNCEMENT", createdAt: "2026-01-01T01:00:00Z", isRead: false,
      }],
      meta: { page: 1, totalPages: 1, total: 1, unreadCount: 1 },
    });
  });
  return state;
}

test("dashboard stays open on temporary auth errors and redirects when the session expires", async ({ page }) => {
  const state = await mockDashboard(page);
  state.meStatus = 503;
  await page.goto("/dashboard/inbox");
  await expect(page.getByText("Chưa kiểm tra được phiên đăng nhập", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/inbox$/);

  state.meStatus = 200;
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText("Tin riêng A")).toBeVisible();

  state.actionStatus = 401;
  state.refreshStatus = 503;
  await page.getByRole("button", { name: "Đánh dấu đã đọc tất cả" }).click();
  await expect(page.getByRole("alert").getByText("Dịch vụ tạm thời gián đoạn")).toBeVisible();
  await expect(page.getByText("Tin riêng A")).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/inbox$/);

  state.meStatus = 401;
  state.refreshStatus = 401;
  await page.getByRole("button", { name: "Đánh dấu đã đọc tất cả" }).click();
  await expect(page).toHaveURL(/\/login\?expired=1$/, { timeout: 30_000 });
});

test("dashboard clears the previous account's inbox when signing in as another user", async ({ page }) => {
  const state = await mockDashboard(page);
  await page.goto("/dashboard/inbox");
  await expect(page.getByText("Tin riêng A")).toBeVisible();
  await page.getByRole("button", { name: "Mở menu tài khoản" }).click();
  await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login$/, { timeout: 30_000 });

  await page.getByLabel("Email").fill("b@example.test");
  await page.locator("#login-password").fill("test-password");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(page.getByRole("button", { name: /Gửi lại mã sau [7-9]\d giây/ })).toBeDisabled();
  await page.getByRole("textbox", { name: "Mã OTP 6 số" }).fill("123456");
  await page.getByRole("button", { name: "Vào dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 });

  let releaseInbox!: () => void;
  state.delayInbox = new Promise<void>((resolve) => { releaseInbox = resolve; });
  try {
    await page.getByRole("link", { name: "Thông báo của tôi, 1 chưa đọc" }).click();
    await expect(page.getByRole("heading", { name: "Thông báo của tôi" })).toBeVisible();
    await expect(page.getByText("Tin riêng A")).toHaveCount(0);
  } finally {
    releaseInbox();
  }
  await expect(page.getByText("Tin riêng B")).toBeVisible();
});
