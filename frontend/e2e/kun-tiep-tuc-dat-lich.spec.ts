import { expect, test } from "@playwright/test";
import bootstrap from "./fixtures/bootstrap.json";

for (const available of [true, false]) {
  test(`Kun chọn giờ: ${available ? "còn trống thì mở bước thông tin" : "hết chỗ thì chọn giờ khác"}`, async ({ page }) => {
    const doctor = bootstrap.data.doctors[0];
    const date = new Date(Date.now() + 31 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const picked = { id: "suggested-slot", date, startTime: "13:00", endTime: "13:30" };
    const alternative = { id: "other-slot", date, startTime: "14:00", endTime: "14:30" };
    const json = (data: unknown) => ({ success: true, data });
    const draft = { departmentId: doctor.department.id, doctorId: doctor.id, date, timeSlotId: picked.id };
    const responseGate = Promise.withResolvers<void>();
    let checked = false;

    await page.route("**/api/nguoi-kham/phien", (route) => route.fulfill({ json: json(null) }));
    await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: json({ isActive: true, value: { fallbackEnabled: true } }) }));
    await page.route("**/api/v1/chatbot/message", (route) => route.fulfill({ json: json({
      sessionId: "kun-check", source: "SYSTEM", state: "READY_TO_BOOK", reply: "Giờ đã chọn chưa được giữ chỗ.",
      draft, draftSummary: {
        doctor: { id: doctor.id, name: doctor.user.fullName, departmentName: doctor.department.name, fee: 250000 },
        slot: picked,
      },
    }) }));
    await page.route("**/api/v1/doctors/*/available-slots?*", async (route) => {
      if (new URL(route.request().url()).searchParams.get("date") !== date) {
        return route.fulfill({ json: json([]) });
      }
      checked = true;
      await responseGate.promise;
      await route.fulfill({ json: json(available ? [picked, alternative] : [alternative]) });
    });
    await page.goto("/");
    await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
    const chat = page.getByRole("dialog", { name: "Kun" });
    await chat.getByRole("textbox").fill("Chọn giờ khám 13:00");
    await chat.getByRole("button", { name: "Gửi", exact: true }).click();
    const summary = chat.getByRole("region", { name: "Giờ khám đã chọn" });
    await expect(summary.getByText("Chưa giữ chỗ", { exact: true })).toBeVisible();
    await summary.getByRole("button", { name: "Tiếp tục đặt lịch" }).click();

    try {
      await expect(page).toHaveURL(/\/dat-lich\?.*continueKun=1/, { timeout: 30_000 });
      await expect.poll(() => checked).toBe(true);
      await expect(page.getByRole("heading", { name: "Thông tin người khám" })).toHaveCount(0);
    } finally {
      responseGate.resolve();
    }
    if (available) {
      await expect(page.getByRole("heading", { name: "Thông tin người khám" })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } else {
      await expect(page.getByRole("heading", { name: "Chọn ngày và giờ khám" })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "Giờ đã chọn trong Kun không còn khả dụng" })).toBeVisible();
      await expect(page.getByRole("radio", { name: "14:00", exact: true })).toBeVisible();
    }
  });
}
