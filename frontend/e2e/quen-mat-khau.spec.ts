import { expect, test, type Page } from "@playwright/test";

// Quên mật khẩu của tài khoản nội bộ: từ trang đăng nhập, qua ba bước; mã sai và lượt hết hạn được báo rõ.
const shot = (page: Page, name: string) => (process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) : undefined);

for (const width of [1280, 390]) {
  test(`quên mật khẩu ở cỡ ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const sent: Record<string, unknown>[] = [];
    let expired = true;
    await page.route(/\/api\/v1\/auth\/dashboard\//, async (route) => {
      const headers = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() === "OPTIONS") return route.fallback();
      if (path.endsWith("/me") || path.endsWith("/refresh")) return route.fulfill({ status: 401, headers, json: { success: false, message: "Chưa đăng nhập" } });
      const body = route.request().postDataJSON();
      if (path.endsWith("/password-reset")) return route.fulfill({ headers, json: { success: true, data: { expiresIn: 300, resendAfterSeconds: 60 } } });
      if (path.endsWith("/verify")) {
        return body.otp === "417082"
          ? route.fulfill({ headers, json: { success: true, data: { resetToken: "giay-phep-thu-nghiem-dai", expiresIn: 300 } } })
          : route.fulfill({ status: 400, headers, json: { success: false, message: "Mã không đúng, đã hết hạn hoặc đã dùng.", code: "PASSWORD_RESET_CODE_INVALID" } });
      }
      if (expired) {
        expired = false;
        return route.fulfill({ status: 400, headers, json: { success: false, message: "Lượt đặt lại đã hết hạn hoặc đã dùng. Hãy lấy mã mới.", code: "PASSWORD_RESET_EXPIRED" } });
      }
      sent.push(body);
      return route.fulfill({ headers, json: { success: true, message: "Đã đặt mật khẩu mới" } });
    });

    const toPassword = async () => {
      await page.getByLabel("Email").fill("bacsi@coso.vn");
      await page.getByRole("button", { name: "Gửi mã" }).click();
      await expect(page.getByRole("heading", { name: "Nhập mã OTP" })).toBeVisible();
    };
    const enter = async (code: string) => {
      await page.locator("#reset-otp").focus();
      await page.keyboard.type(code);
      await page.getByRole("button", { name: "Tiếp tục" }).click();
    };
    const change = async (next: string, again: string) => {
      await page.locator("#reset-password").fill(next);
      await page.locator("#reset-confirm").fill(again);
      await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
    };

    await page.goto("/login");
    await shot(page, `mk-0-${width}`);
    await page.getByRole("link", { name: "Quên mật khẩu?" }).click();
    await expect(page.getByRole("heading", { name: "Quên mật khẩu" })).toBeVisible();
    await shot(page, `mk-1-${width}`);
    await toPassword();
    await enter("000000");
    await expect(page.getByText("Mã không đúng, đã hết hạn hoặc đã dùng.")).toBeVisible();
    await shot(page, `mk-2-${width}`);
    await enter("417082");
    await change("mat-khau-moi", "khong-khop-dau");
    await expect(page.getByText("Hai mật khẩu chưa khớp")).toBeVisible();
    await shot(page, `mk-3-${width}`);
    await change("mat-khau-moi", "mat-khau-moi");
    // Lượt đặt lại hết hạn: quay về bước lấy mã mới, không kẹt ở bước ba.
    await expect(page.getByText("Hãy lấy mã mới.")).toBeVisible();
    await toPassword();
    await enter("417082");
    await change("mat-khau-moi", "mat-khau-moi");
    await expect(page.getByRole("heading", { name: "Đã đặt mật khẩu mới" })).toBeVisible();
    await shot(page, `mk-4-${width}`);
    expect(sent).toEqual([{ resetToken: "giay-phep-thu-nghiem-dai", newPassword: "mat-khau-moi" }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
