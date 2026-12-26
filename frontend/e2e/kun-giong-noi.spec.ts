import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const envelope = (data: unknown) => ({ success: true, data });

// Trình duyệt kiểm thử không có micro và giọng Việt: thay bằng bản giả, `voice` quyết định có hỗ trợ hay không.
const fakeSpeech = (voice: boolean) => {
  const state = { spoken: [] as string[], cancelled: 0, aborted: 0 };
  Object.assign(window, { __speech: state });
  class FakeRecognition {
    onstart: (() => void) | null = null;
    onresult: ((event: unknown) => void) | null = null;
    onerror: ((event: { error: string }) => void) | null = null;
    onend: (() => void) | null = null;
    start() { Object.assign(window, { __recognition: this }); if (!(window as never as { __holdMic?: boolean }).__holdMic) this.onstart?.(); }
    stop() { this.onend?.(); }
    abort() { state.aborted += 1; this.onend?.(); }
  }
  Object.assign(window, { SpeechRecognition: voice ? FakeRecognition : undefined, webkitSpeechRecognition: undefined });
  const synth = Object.assign(new EventTarget(), {
    getVoices: () => (voice ? [{ lang: "vi-VN", name: "Giọng thử" }] : [{ lang: "en-US", name: "English" }]),
    speak: (item: { text: string }) => { state.spoken.push(item.text); },
    cancel: () => { state.cancelled += 1; },
  });
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  Object.assign(window, { SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
};

for (const voice of [true, false]) {
  test(voice ? "nói chỉ điền ô nhập, bấm Nghe mới đọc, đóng khung thì dừng" : "trình duyệt không hỗ trợ thì ẩn micro, bấm Nghe thì báo cách khắc phục", async ({ page }, testInfo) => {
    const sent: string[] = [];
    await page.addInitScript(fakeSpeech, voice);
    await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: envelope(null) }));
    await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: envelope({ isActive: true, value: { faqEnabled: true } }) }));
    await page.route("**/api/v1/chatbot/message", async (route) => {
      sent.push(route.request().postDataJSON().message);
      await route.fulfill({ json: envelope({ sessionId: "voice", source: "SYSTEM", state: "IDLE", reply: "Cơ sở mở cửa từ 7 giờ. Quý khách đến sớm nhé." }) });
    });
    const response = await page.goto("/ho-tro");
    expect(response!.headers()["permissions-policy"]).toContain("microphone=(self)");
    const open = page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Kun" });
    const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
    await expect(input).toBeEnabled();
    const mic = dialog.getByRole("button", { name: "Nói để nhập" });
    const send = dialog.getByRole("button", { name: "Gửi", exact: true });

    if (!voice) {
      await expect(send).toBeVisible();
      await expect(mic).toHaveCount(0);
      await input.fill("mấy giờ mở cửa");
      await send.click();
      await expect(dialog.getByText(/Cơ sở mở cửa/)).toBeVisible();
      await expect(dialog.getByText(/chưa có giọng đọc tiếng Việt/)).toHaveCount(0);
      await dialog.getByRole("button", { name: "Nghe câu trả lời" }).last().click();
      await expect(dialog.getByText(/chưa có giọng đọc tiếng Việt/)).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("thieu-giong.png") });
      return;
    }

    await mic.click();
    await expect(dialog.getByText(/^Đang nghe\./)).toBeVisible();
    await expect(input).toHaveCount(0);
    await page.evaluate(() => (window as never as { __recognition: { onresult: (event: unknown) => void } }).__recognition.onresult({ results: [[{ transcript: "mấy giờ " }], [{ transcript: "mở cửa" }]] }));
    await expect(dialog.getByText("mấy giờ mở cửa")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("dang-nghe.png") });
    await dialog.getByRole("button", { name: "Xong" }).click();
    await expect(input).toHaveValue("mấy giờ mở cửa");

    // Ô đã có chữ: micro vẫn còn, lời nói nối thêm vào sau, "Hủy" trả lại chữ cũ.
    await mic.click();
    await page.evaluate(() => (window as never as { __recognition: { onresult: (event: unknown) => void } }).__recognition.onresult({ results: [[{ transcript: "chủ nhật" }]] }));
    await expect(dialog.getByText("mấy giờ mở cửa chủ nhật")).toBeVisible();
    await dialog.getByRole("button", { name: "Hủy" }).click();
    await expect(input).toHaveValue("mấy giờ mở cửa");
    expect(sent).toEqual([]);

    await send.click();
    await expect(dialog.getByText(/Cơ sở mở cửa/)).toBeVisible();
    expect(sent).toEqual(["mấy giờ mở cửa"]);
    const speech = () => page.evaluate(() => (window as never as { __speech: { spoken: string[]; cancelled: number; aborted: number } }).__speech);
    expect((await speech()).spoken).toEqual([]);

    const listen = dialog.getByRole("button", { name: "Nghe câu trả lời" });
    await listen.last().click();
    await expect(dialog.getByRole("button", { name: "Dừng đọc câu trả lời" })).toHaveCount(1);
    expect((await speech()).spoken).toEqual(["Cơ sở mở cửa từ 7 giờ.", "Quý khách đến sớm nhé."]);
    await page.screenshot({ path: testInfo.outputPath("dang-doc.png") });

    // Bấm micro thì ngừng đọc; bị từ chối quyền thì báo rõ và vẫn gõ được.
    await mic.click();
    await expect(dialog.getByRole("button", { name: "Dừng đọc câu trả lời" })).toHaveCount(0);
    await page.evaluate(() => {
      const current = (window as never as { __recognition: { onerror: (event: unknown) => void; onend: () => void } }).__recognition;
      current.onerror({ error: "not-allowed" });
      current.onend();
    });
    await expect(dialog.getByText(/Micro đang bị chặn|chưa nhận được giọng nói/)).toBeVisible();

    await mic.click();
    const before = (await speech()).aborted;
    await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect((await speech()).aborted).toBe(before + 1);
  });
}

test("điện thoại: chờ cấp quyền thì chưa báo đang nghe, gửi xong hạ bàn phím và cuộn theo tin mới", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.addInitScript(fakeSpeech, true);
  await page.addInitScript(() => {
    const permission = Object.assign(new EventTarget(), { state: "prompt" });
    Object.assign(window, { __holdMic: true, __permission: permission });
    Object.defineProperty(navigator, "permissions", { value: { query: async () => permission }, configurable: true });
  });
  await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: envelope(null) }));
  await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: envelope({ isActive: true, value: { faqEnabled: true } }) }));
  await page.route("**/api/v1/chatbot/message", (route) => route.fulfill({ json: envelope({ sessionId: "voice", source: "SYSTEM", state: "IDLE", reply: `${"Dòng trả lời khá dài để khung phải cuộn.\n".repeat(12)}Hết câu.` }) }));
  await page.goto("/ho-tro");
  await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
  const dialog = page.getByRole("dialog", { name: "Kun" });
  const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
  await expect(input).toBeEnabled();
  await expect(input).not.toBeFocused();

  await dialog.getByRole("button", { name: "Nói để nhập" }).click();
  await expect(dialog.getByText(/Đang mở micro/)).toBeVisible();
  await expect(dialog.getByText(/^Đang nghe\./)).toHaveCount(0);
  await page.evaluate(() => (window as never as { __recognition: { onstart: () => void } }).__recognition.onstart());
  await expect(dialog.getByText(/^Đang nghe\./)).toBeVisible();
  await dialog.getByRole("button", { name: "Hủy" }).click();

  const setPermission = (state: string) => page.evaluate((next) => {
    const permission = (window as never as { __permission: EventTarget & { state: string } }).__permission;
    permission.state = next;
    permission.dispatchEvent(new Event("change"));
  }, state);
  await setPermission("denied");
  await dialog.getByRole("button", { name: "Micro đang bị chặn" }).click();
  await expect(dialog.getByText(/Quý khách bấm biểu tượng cạnh địa chỉ trang/)).toBeVisible();
  await setPermission("granted");
  await expect(dialog.getByText(/Quý khách bấm biểu tượng cạnh địa chỉ trang/)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Nói để nhập" })).toBeVisible();

  for (const question of ["mấy giờ mở cửa", "có khám chủ nhật không"]) {
    await input.tap();
    await expect(input).toBeFocused();
    await input.fill(question);
    await dialog.getByRole("button", { name: "Gửi", exact: true }).tap();
    await expect(input).not.toBeFocused();
    await expect(dialog.getByText(/Hết câu\./).last()).toBeInViewport();
  }
  await expect(dialog.getByText(/Hết câu\./)).toHaveCount(2);
  await expect(dialog.getByText(/Hết câu\./).last()).toBeInViewport();
  await context.close();
});

for (const voice of [true, false]) {
  test(`bài viết: bấm Nghe bài này ${voice ? "thì đọc từ tiêu đề, bấm lại thì dừng" : "khi thiếu giọng tiếng Việt thì báo rõ"}`, async ({ page }, testInfo) => {
    await page.addInitScript(fakeSpeech, voice);
    await page.goto("/kien-thuc/chuan-bi-truoc-kham");
    const listen = page.getByRole("button", { name: "Nghe bài này" });
    const spoken = () => page.evaluate(() => (window as never as { __speech: { spoken: string[] } }).__speech.spoken);
    await expect(listen).toBeVisible();
    expect(await spoken()).toEqual([]);
    // Trang vừa mở có thể chưa gắn xong thao tác bấm.
    const result = voice ? page.getByRole("button", { name: "Dừng đọc" }) : page.getByText(/chưa có giọng đọc tiếng Việt/);
    await expect(async () => {
      if (await listen.isVisible()) await listen.click();
      await expect(result).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await page.screenshot({ path: testInfo.outputPath("bai-viet.png") });
    if (!voice) return;
    const parts = await spoken();
    expect(parts[0]).toBe("Chuẩn bị trước buổi khám đầu tiên");
    expect(parts).toContain("Nội dung kiểm thử bài viết.");
    await result.click();
    await expect(listen).toBeVisible();
  });
}
