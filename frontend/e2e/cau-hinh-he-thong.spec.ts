import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

async function mockConfiguration(page: Page, edit: boolean) {
  const policy = { bookingOpenDays: 14, otpValidityMinutes: 5, otpResendSeconds: 60, patientWebIdleMinutes: 30 };
  const limits = {
    bookingOpenDays: { min: 7, max: 60, group: "booking", section: "Thời gian mở đặt lịch", label: "Số ngày mở đặt lịch", unit: "ngày", hint: "Tính cả hôm nay." },
    otpValidityMinutes: { min: 2, max: 10, group: "otp", section: "Hiệu lực và gửi lại mã", label: "Hiệu lực mã OTP", unit: "phút", hint: "Áp dụng với mã cấp mới." },
    otpResendSeconds: { min: 30, max: 180, group: "otp", section: "Hiệu lực và gửi lại mã", label: "Chờ giữa hai lần gửi mã", unit: "giây", hint: "Khoảng chờ tối thiểu." },
    patientWebIdleMinutes: { min: 5, max: 120, group: "sessions", section: "Phiên người khám", label: "Web tự đăng xuất", unit: "phút", hint: "Tính thời gian không hoạt động." },
  };
  const defaults = { ...policy };
  const relations = [{ lower: "otpResendSeconds", lowerFactor: 1, upper: "otpValidityMinutes", upperFactor: 60, message: "Thời gian chờ gửi lại mã không được dài hơn hiệu lực mã OTP." }];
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
    return reply({ policy, limits, defaults, relations });
  });

  await page.goto("/dashboard/system-configuration");
  await expect(page.getByRole("heading", { name: "Cấu hình hệ thống" })).toBeVisible();
  return writes;
}

test("quản trị xem mô tả, sửa nhiều nhóm và chỉ lưu các số hợp lệ đã thay đổi", async ({ page }) => {
  const writes = await mockConfiguration(page, true);
  await page.getByRole("spinbutton", { name: "Số ngày mở đặt lịch" }).fill("30");
  await page.getByRole("button", { name: "Xác thực và bảo mật" }).click();
  const otp = page.getByRole("spinbutton", { name: "Hiệu lực mã OTP" });
  await expect(otp).toHaveAccessibleDescription(/Áp dụng với mã cấp mới/);
  await otp.fill("0");
  await expect(page.getByRole("button", { name: "Lưu thay đổi (2)" })).toBeDisabled();
  await otp.fill("7");
  await page.getByRole("button", { name: "Lưu thay đổi (2)" }).click();
  await expect(page.getByRole("dialog", { name: "Xác nhận thay đổi cấu hình" })).toBeVisible();
  await page.getByRole("button", { name: "Xác nhận lưu" }).click();
  await expect.poll(() => writes).toEqual([{ bookingOpenDays: 30, otpValidityMinutes: 7 }]);
  await expect(otp).toHaveValue("7");
  await expect(page.getByRole("button", { name: "Lưu thay đổi" })).toBeDisabled();
});

test("hai số mâu thuẫn nhau thì báo rõ và chưa cho lưu, sửa lại thì lưu được", async ({ page }) => {
  const writes = await mockConfiguration(page, true);
  await page.getByRole("button", { name: "Xác thực và bảo mật" }).click();
  await page.getByRole("spinbutton", { name: "Hiệu lực mã OTP" }).fill("2");
  const resend = page.getByRole("spinbutton", { name: "Chờ giữa hai lần gửi mã" });
  await resend.fill("180");
  const warning = page.getByText("Thời gian chờ gửi lại mã không được dài hơn hiệu lực mã OTP.");
  await expect(warning).toBeVisible();
  await expect(page.getByRole("button", { name: "Lưu thay đổi (2)" })).toBeDisabled();
  await resend.fill("90");
  await expect(warning).toHaveCount(0);
  await page.getByRole("button", { name: "Lưu thay đổi (2)" }).click();
  await expect(page.getByRole("dialog", { name: "Xác nhận thay đổi cấu hình" })).toBeVisible();
  await page.getByRole("button", { name: "Xác nhận lưu" }).click();
  await expect.poll(() => writes).toEqual([{ otpValidityMinutes: 2, otpResendSeconds: 90 }]);
});

test("nhật ký hiện giá trị cũ và mới của tham số", async ({ page }) => {
  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/audit-logs(?:\?.*)?)$/, (route) => route.fulfill({
    json: { success: true, data: route.request().url().endsWith("/me")
      ? { id: "operator", fullName: "Quản trị thử nghiệm", role: "ADMIN", permissions: ["audit.view"] }
      : { items: [{ id: "a1", actorName: "Quản trị thử nghiệm", actorRole: "ADMIN", action: "SYSTEM_CONFIGURATION_UPDATED", targetType: "APP_SETTING", targetId: "chatbot_runtime", ipAddress: null, createdAt: "2026-12-25T00:00:00.000Z",
          meta: { changes: [{ key: "isActive", label: "Bật trợ lý Kun", unit: "", from: true, to: false }, { key: "bookingOpenDays", label: "Số ngày mở đặt lịch", unit: "ngày", from: 14, to: 30 }] } }],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } } },
    headers: { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" },
  }));
  await page.goto("/dashboard/audit-logs");
  await page.getByRole("cell", { name: "Cập nhật tham số hệ thống" }).click();
  await expect(page.getByText("Bật → Tắt")).toBeVisible();
  await expect(page.getByText("14 ngày → 30 ngày")).toBeVisible();
});

test("tài khoản có quyền xem đọc được mô tả nhưng không thể lưu cấu hình", async ({ page }) => {
  const writes = await mockConfiguration(page, false);
  await page.getByRole("button", { name: "Phiên và đăng nhập" }).click();
  await expect(page.getByRole("spinbutton", { name: "Web tự đăng xuất" })).toHaveAttribute("readonly", "");
  await expect(page.getByRole("button", { name: "Lưu thay đổi" })).toHaveCount(0);
  expect(writes).toEqual([]);
});


test("đặt nhóm về mặc định chỉ sửa bản nháp của nhóm đang mở", async ({ page }) => {
  const writes = await mockConfiguration(page, true);
  const booking = page.getByRole("spinbutton", { name: "Số ngày mở đặt lịch" });
  await booking.fill("30");
  await page.getByRole("button", { name: "Xác thực và bảo mật" }).click();
  await page.getByRole("spinbutton", { name: "Hiệu lực mã OTP" }).fill("7");
  await page.getByRole("button", { name: "Đặt nhóm về mặc định" }).click();
  await expect(page.getByRole("spinbutton", { name: "Hiệu lực mã OTP" })).toHaveValue("5");
  expect(writes).toEqual([]);
  await page.getByRole("button", { name: /Chính sách đặt lịch/ }).click();
  await expect(booking).toHaveValue("30");
  await page.getByRole("button", { name: "Lưu thay đổi (1)" }).click();
  await expect(page.getByRole("dialog")).toContainText("14 → 30");
  await page.getByRole("button", { name: "Xác nhận lưu" }).click();
  await expect.poll(() => writes).toEqual([{ bookingOpenDays: 30 }]);
});
