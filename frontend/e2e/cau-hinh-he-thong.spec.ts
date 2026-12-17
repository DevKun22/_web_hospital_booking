import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

async function mockConfiguration(page: Page, edit: boolean) {
  const policy = { bookingOpenDays: 14, otpValidityMinutes: 5, patientWebIdleMinutes: 30 };
  const limits = {
    bookingOpenDays: { min: 7, max: 60, group: "booking", label: "Số ngày mở đặt lịch", unit: "ngày", hint: "Tính cả hôm nay." },
    otpValidityMinutes: { min: 2, max: 10, group: "otp", label: "Hiệu lực mã OTP", unit: "phút", hint: "Áp dụng với mã cấp mới." },
    patientWebIdleMinutes: { min: 5, max: 120, group: "sessions", label: "Web tự đăng xuất", unit: "phút", hint: "Tính thời gian không hoạt động." },
  };
  const defaults = { ...policy };
  const writes: unknown[] = [];

  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/policy)$/, async (route) => {
    const reply = (data: unknown) => route.fulfill({
      json: { success: true, data },
      headers: { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" },
    });
    if (route.request().url().endsWith("/auth/dashboard/me")) {
      return reply({ id: "operator", fullName: "Quản trị thử nghiệm", role: edit ? "ADMIN" : "STAFF", permissions: edit ? ["settings.view", "settings.edit"] : ["settings.view"] });
    }
    if (route.request().method() === "PUT") {
      const patch = route.request().postDataJSON();
      writes.push(patch);
      Object.assign(policy, patch);
    }
    return reply({ policy, limits, defaults });
  });

  await page.goto("/dashboard/system-configuration");
  await expect(page.getByRole("heading", { name: "Cấu hình hệ thống" })).toBeVisible();
  return writes;
}

test("quản trị xem mô tả, sửa nhiều nhóm và chỉ lưu các số hợp lệ đã thay đổi", async ({ page }) => {
  const writes = await mockConfiguration(page, true);
  await page.getByRole("spinbutton", { name: "Số ngày mở đặt lịch" }).fill("30");
  await page.getByRole("tab", { name: "Xác thực OTP" }).click();
  const otp = page.getByRole("spinbutton", { name: "Hiệu lực mã OTP" });
  await expect(otp).toHaveAccessibleDescription(/Áp dụng với mã cấp mới/);
  await otp.fill("0");
  await expect(page.getByRole("button", { name: "Lưu thay đổi (2)" })).toBeDisabled();
  await otp.fill("7");
  await page.getByRole("button", { name: "Lưu thay đổi (2)" }).click();
  await expect.poll(() => writes).toEqual([{ bookingOpenDays: 30, otpValidityMinutes: 7 }]);
  await expect(otp).toHaveValue("7");
  await expect(page.getByRole("button", { name: "Lưu thay đổi" })).toBeDisabled();
});

test("tài khoản có quyền xem đọc được mô tả nhưng không thể lưu cấu hình", async ({ page }) => {
  const writes = await mockConfiguration(page, false);
  await page.getByRole("tab", { name: "Phiên và đăng nhập" }).click();
  await expect(page.getByRole("spinbutton", { name: "Web tự đăng xuất" })).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: "Lưu thay đổi" })).toHaveCount(0);
  expect(writes).toEqual([]);
});
