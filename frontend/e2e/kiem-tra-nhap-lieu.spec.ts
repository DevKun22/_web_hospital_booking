import { expect, test } from "@playwright/test";

// Ô thông tin cá nhân: sai thì báo ngay dưới ô và chưa gửi; dữ liệu cũ ở ô khác không chặn việc lưu.
test.describe.configure({ timeout: 120_000 });

const shot = process.env.SHOT_DIR;
const profile = {
  id: "p1", fullName: "Nguyễn Thử Nghiệm", email: "thu@example.test", phone: "0912345678", role: "PATIENT", isActive: true,
  patientProfile: { dateOfBirth: "1990-05-01T00:00:00.000Z", gender: "MALE", cccd: "000000000000000", address: "Địa chỉ cũ", hasBHYT: false, healthInsuranceCode: null, registeredHospital: null, bloodType: "O", height: 170, weight: 65, allergies: null, medicalHistory: null, familyHistory: null, healthConsentVersion: null },
};

for (const width of [390, 1280]) {
  test(`hồ sơ: báo lỗi tại ô, chỉ gửi ô vừa đổi ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    const sent: Record<string, unknown>[] = [];
    await page.route(/\/portal\/ho-so$/, (route) => {
      if (route.request().method() !== "GET") sent.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true, data: profile } });
    });
    await page.route(/\/portal\/nguoi-than$/, (route) => route.fulfill({ json: { success: true, data: [] } }));
    await page.goto("/tai-khoan/ho-so");

    // CCCD cũ sai dạng nhưng chưa sửa: vẫn lưu được địa chỉ, và không gửi lại CCCD.
    await page.getByLabel("Địa chỉ").fill("Địa chỉ mới");
    await page.getByRole("button", { name: /^Lưu/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ address: "Địa chỉ mới", hasBHYT: false, healthInsuranceCode: null, registeredHospital: null });

    await page.getByLabel(/^Họ và tên/).fill("q".repeat(20));
    await page.getByLabel("CCCD/Định danh").fill("123");
    await page.getByLabel("Địa chỉ").click();
    await expect(page.getByText("Họ tên có một chữ lặp quá nhiều lần. Vui lòng xem lại.")).toBeVisible();
    await expect(page.getByText("Số CCCD gồm đúng 12 số, 3 số đầu từ 001 đến 096. Vui lòng xem lại trên thẻ.")).toBeVisible();
    if (shot) await page.screenshot({ path: `${shot}/nhap-ho-so-${width}.png` });
    await page.getByRole("button", { name: /^Lưu/ }).click();
    await page.waitForTimeout(300);
    expect(sent).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
