import { expect, test } from "@playwright/test";
import { CHATBOT_STORAGE_KEY } from "../lib/chatbot-ui";
import { PATIENT_SESSION_CHANGE_KEY } from "../lib/patient-session-client";

const envelope = (data: unknown) => ({ success: true, data });
const settings = envelope({ isActive: true, value: { faqEnabled: true } });
const user = (id: string) => ({ id, fullName: `Người khám ${id}`, email: `${id}@example.test` });
const reply = (content: string) => envelope({ sessionId: "new-session", source: "SYSTEM", state: "IDLE", reply: content });

test("giữ yêu cầu tóm tắt tới khi cấu hình và phiên đều sẵn sàng, gửi đúng một lần", async ({ page }) => {
  const configGate = Promise.withResolvers<void>();
  const sessionGate = Promise.withResolvers<void>();
  const messages: unknown[] = [];
  await page.route("**/api/v1/chatbot/settings", async (route) => {
    await configGate.promise;
    await route.fulfill({ json: settings });
  });
  await page.route("**/api/nguoi-kham/phien", async (route) => {
    await sessionGate.promise;
    await route.fulfill({ json: envelope(null) });
  });
  await page.route("**/api/v1/chatbot/message", async (route) => {
    messages.push(route.request().postDataJSON());
    await route.fulfill({ json: reply("Đây là phần tóm tắt.") });
  });
  await page.goto("/kien-thuc/chuan-bi-truoc-kham");
  await page.getByRole("button", { name: "Tóm tắt bài này với Kun" }).click();
  const dialog = page.getByRole("dialog", { name: "Kun" });
  await expect(dialog.getByText("Kun sẽ gửi câu hỏi khi sẵn sàng.")).toBeVisible();
  configGate.resolve();
  await expect(dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" })).toBeDisabled();
  expect(messages).toHaveLength(0);
  sessionGate.resolve();
  await expect(dialog.getByText("Đây là phần tóm tắt.")).toBeVisible();
  expect(messages).toEqual([expect.objectContaining({
    action: expect.objectContaining({
      type: "SUMMARIZE_ARTICLE",
      payload: { articleSlug: "chuan-bi-truoc-kham" },
    }),
  })]);
});

test("chỉ hiện lịch sử khi chủ phiên khớp, và bỏ phản hồi cũ khi đổi tài khoản", async ({ page }) => {
  const firstCheck = Promise.withResolvers<void>();
  const checkAfterSwitch = Promise.withResolvers<void>();
  const oldReply = Promise.withResolvers<void>();
  let active = "account-a";
  let checkedAfterSwitch = false;
  const messages: Array<{ sessionId?: string; action?: { type?: string } }> = [];
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 2,
      ownerId: "account-a",
      sessionId: "account-a-session",
      savedAt: Date.now(),
      messages: [{ id: "old-history", role: "assistant", content: "Lịch hẹn riêng của tài khoản A" }],
    }));
  }, { key: CHATBOT_STORAGE_KEY });
  await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: settings }));
  await page.route("**/api/nguoi-kham/phien", async (route) => {
    const owner = active;
    if (owner === "account-a") await firstCheck.promise;
    else {
      checkedAfterSwitch = true;
      await checkAfterSwitch.promise;
    }
    await route.fulfill({ json: envelope(user(owner)) });
  });
  await page.route("**/api/nguoi-kham/tro-ly", async (route) => {
    messages.push(route.request().postDataJSON());
    if (messages.length === 1) {
      await oldReply.promise;
      await route.fulfill({ json: reply("Phản hồi đến muộn của A") });
    } else {
      await route.fulfill({ json: reply("Phản hồi cho B") });
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
  const dialog = page.getByRole("dialog", { name: "Kun" });
  const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
  const history = dialog.getByText("Lịch hẹn riêng của tài khoản A", { exact: true });
  await expect(history).toHaveCount(0);
  await expect(input).toBeDisabled();
  firstCheck.resolve();
  await expect(history).toBeVisible();
  await input.fill("Xem lịch của tôi");
  await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect.poll(() => messages[0]?.sessionId).toBe("account-a-session");

  active = "account-b";
  await page.evaluate((key) => window.dispatchEvent(new StorageEvent("storage", { key, newValue: "account-changed" })), PATIENT_SESSION_CHANGE_KEY);
  await expect.poll(() => checkedAfterSwitch).toBe(true);
  await expect(history).toHaveCount(0);
  await expect(input).toBeDisabled();
  checkAfterSwitch.resolve();
  await expect(input).toBeEnabled();
  oldReply.resolve();
  // Cuộc trò chuyện mới của B: Kun tự nhắc việc đang chờ trước, rồi mới tới câu B hỏi.
  await expect(dialog.getByText("Phản hồi cho B")).toHaveCount(1);
  expect(messages[1]?.action?.type).toBe("ACCOUNT_OVERVIEW");
  await input.fill("Hỏi về chuyên khoa");
  await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(dialog.getByText("Phản hồi cho B")).toHaveCount(2);
  expect(messages[1]?.sessionId).toBeUndefined();
  await expect(dialog.getByText("Phản hồi đến muộn của A")).toHaveCount(0);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "null"), CHATBOT_STORAGE_KEY);
  expect(stored.ownerId).toBe("account-b");
  expect(JSON.stringify(stored)).not.toContain("tài khoản A");
});
