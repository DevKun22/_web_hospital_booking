import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const ID = "22222222-2222-4222-8222-222222222222";
const envelope = (data: unknown) => ({ success: true, data });
const invoice = {
  id: ID, invoiceCode: "INV-KUN-CONG", status: "UNPAID",
  totalAmount: 100000, finalAmount: 100000, bhytDiscount: 0, createdAt: "2026-12-01T00:00:00Z",
  appointment: { patientName: "Nguyễn Thử Nghiệm", dependentProfileId: null, department: { name: "Nội tổng quát" } },
};

for (const width of [390, 1280]) {
  test(`cổng người khám mở được Kun, nhắc việc và thẻ mở đúng trang ở ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    const sent: Array<{ action?: { type?: string } }> = [];
    await page.route("**/api/v1/chatbot/settings", (route) => route.fulfill({ json: envelope({ isActive: true, value: { faqEnabled: true } }) }));
    await page.route("**/api/nguoi-kham/portal/hoa-don?*", (route) => route.fulfill({ json: { ...envelope([invoice]), meta: { totalPages: 1, page: 1, total: 1, limit: 50 } } }));
    await page.route("**/api/nguoi-kham/tro-ly", async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({
        json: envelope({
          sessionId: "cong-session", source: "SYSTEM", state: "SHOWING_ACCOUNT", reply: "Đây là việc đang chờ Quý khách. Ngoài ra có 2 thông báo chưa đọc.",
          results: [
            { type: "records", title: "Chờ trả (4)", total: 4, viewAll: { label: "Xem 4 hóa đơn thử", tab: "paid" }, items: [
              { type: "record", id: ID, kind: "invoice", title: "100.000 đ", subtitle: "INV-KUN-CONG", statusLabel: "Chờ trả", tone: "TODO" },
              { type: "record", id: "khac", kind: "invoice", title: "50.000 đ", subtitle: "INV-THU-HAI", statusLabel: "Chờ trả", tone: "TODO" },
            ] },
            { type: "records", title: "Lịch sắp tới (1)", total: 1, items: [{ type: "record", id: "lich", kind: "appointment", title: "14:30 ngày 24/12/2026", subtitle: "Bác sĩ thử", statusLabel: "Hôm nay", tone: "UPCOMING" }] },
            { type: "records", title: "Chờ hoàn (1)", total: 1, items: [{ type: "record", id: "hoan", kind: "invoice", title: "99.000 đ", subtitle: "INV-HOAN", statusLabel: "Chờ hoàn", tone: "DONE" }] },
          ],
        }),
      });
    });

    await page.goto("/tai-khoan/hoa-don");
    const launcher = page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ });
    await expect(launcher).toBeVisible();
    if (width < 1024) {
      const nav = await page.getByRole("navigation", { name: "Điều hướng tài khoản" }).boundingBox();
      const button = await launcher.boundingBox();
      expect(button!.y + button!.height).toBeLessThanOrEqual(nav!.y);
      await page.getByRole("button", { name: "Cá nhân" }).click();
      await expect(page.locator(".kun-launcher")).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(launcher).toBeVisible();
    }
    await page.screenshot({ path: testInfo.outputPath("cong-dong.png") });

    await launcher.click();
    const dialog = page.getByRole("dialog", { name: "Kun" });
    await expect(dialog.getByText("Ngoài ra có 2 thông báo chưa đọc.", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Chào Quý khách, có 6 việc đang chờ" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Kết quả khám" })).toBeVisible();
    expect(sent.map((item) => item.action?.type)).toEqual(["ACCOUNT_OVERVIEW"]);
    // Mỗi nhóm một thẻ có nhãn trạng thái, phần còn lại sau "Xem thêm".
    await expect(dialog.getByRole("link", { name: /Hôm nay/ })).toBeVisible();
    await expect(dialog.getByText("INV-THU-HAI")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("cong-mo.png") });
    await dialog.getByRole("button", { name: "Xem thêm 3 việc" }).click();
    await expect(dialog.getByText("INV-THU-HAI")).toBeVisible();

    // Liên kết tới chính trang đang mở: khung chat đóng và trang chuyển sang đúng phần máy chủ khai báo.
    await dialog.getByRole("link", { name: "Xem 4 hóa đơn thử" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/tai-khoan\/hoa-don\?tab=paid$/);
    await expect(page.getByRole("tab", { name: "Đã thanh toán" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "Chờ trả" }).click();
    await expect(page.getByRole("tab", { name: "Chờ trả" })).toHaveAttribute("aria-selected", "true");

    await launcher.click();
    await dialog.getByRole("link", { name: /INV-KUN-CONG/ }).click();
    await expect(page).toHaveURL(new RegExp(`/tai-khoan/hoa-don/${ID}$`));
    await expect(dialog).toHaveCount(0);
  });
}
