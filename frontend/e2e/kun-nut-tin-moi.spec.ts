import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const reply = (data: unknown) => ({ success: true, data });

test("đang đọc tin cũ thì hiện nút về cuối; có câu trả lời mới thì báo Tin mới, bấm là xuống cuối", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 700 });
  let release = () => {};
  let count = 0;
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: reply(null) }));
  await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: reply({ isActive: true, value: { faqEnabled: true } }) }));
  await page.route("**/api/v1/chatbot/message", async (route) => {
    count += 1;
    if (count === 2) await new Promise<void>((resolve) => { release = resolve; });
    return route.fulfill({ json: reply({ sessionId: "kun-cuon", reply: Array(30).fill(`Câu trả lời ${count}.`).join("\n\n"), state: "IDLE", source: "SYSTEM", results: [] }) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
  const send = async (text: string) => {
    await expect(input).toBeEnabled();
    await input.fill(text);
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
  };
  const jump = dialog.getByRole("button", { name: /cuộn xuống tin mới nhất/i });

  await send("câu một");
  await expect(dialog.getByText("Câu trả lời 1.").last()).toBeInViewport();
  await expect(jump).toHaveCount(0);

  await send("câu hai");
  const list = dialog.locator("[aria-live=polite].overflow-y-auto").first();
  await expect.poll(() => count).toBe(2);
  await expect.poll(() => list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(2);
  await list.hover();
  await page.mouse.wheel(0, -300);
  await expect(jump).toHaveText("");
  await page.screenshot({ path: testInfo.outputPath("mui-ten.png") });

  release();
  await expect(jump).toHaveText("Tin mới");
  await page.waitForTimeout(300);
  await page.screenshot({ path: testInfo.outputPath("tin-moi.png") });
  await jump.click();
  await expect(jump).toHaveCount(0);
  await expect.poll(() => list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(2);
});
