import { expect, test, type Page } from "@playwright/test";

// Hồ sơ bản thân và người thân dùng cùng phần thẻ BHYT, dị ứng và tiền sử.
test.describe.configure({ timeout: 120_000 });

const shot = process.env.SHOT_DIR;
const profile = {
  id: "p1", fullName: "Nguyễn Thử Nghiệm", email: "thu@example.test", phone: "0912345678", role: "PATIENT", isActive: true,
  patientProfile: { dateOfBirth: "1990-05-01T00:00:00.000Z", gender: "MALE", cccd: null, address: null, hasBHYT: true, healthInsuranceCode: "DN4010123456789", registeredHospital: "Trạm y tế mẫu", allergies: null, medicalHistory: "Không có", familyHistory: null, healthConsentVersion: null },
};
const person = { id: "d1", fullName: "Trần Thị Mẫu", relationship: "PARENT", dateOfBirth: null, gender: null, hasBHYT: false, consentVersion: "v1" };
const child = { ...person, id: "d2", fullName: "Nguyễn Bé Mẫu", relationship: "CHILD", dateOfBirth: "2019-02-03T00:00:00.000Z", gender: "FEMALE" };

async function open(page: Page, path: string) {
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  const sent: Array<{ method: string; body: Record<string, unknown> }> = [];
  const answer = (data: unknown) => (route: Parameters<Parameters<Page["route"]>[1]>[0]) => {
    if (route.request().method() !== "GET") sent.push({ method: route.request().method(), body: route.request().postDataJSON() });
    return route.fulfill({ json: { success: true, data: route.request().method() === "GET" ? data : person } });
  };
  await page.route(/\/portal\/ho-so$/, answer(profile));
  await page.route(/\/portal\/nguoi-than$/, answer([person, child]));
  await page.route(/\/portal\/nguoi-than\/d1$/, answer(person));
  await page.goto(path);
  return sent;
}
const save = (page: Page) => page.getByRole("button", { name: "Lưu thay đổi" }).click();
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const width of [390, 1280]) {
  test(`bản thân: khai dị ứng cần đồng ý, bỏ thẻ BHYT hỏi lại ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const sent = await open(page, "/tai-khoan/ho-so");
    const allergies = page.getByRole("group", { name: "Dị ứng", exact: true });
    await expect(allergies.getByText("Chưa khai")).toBeVisible();
    await expect(page.getByRole("group", { name: "Tiền sử bệnh" }).getByRole("button", { name: "Không có" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Nhóm máu")).toHaveCount(0);

    await allergies.getByRole("button", { name: "Có", exact: true }).click();
    await allergies.getByLabel("Dị ứng với gì?").fill("Penicillin, nổi mẩn");
    await save(page);
    expect(sent).toHaveLength(0);
    await page.getByLabel(/Đồng ý cho cơ sở khám lưu/).check();
    if (shot) await page.screenshot({ path: `${shot}/ho-so-ban-than-${width}.png`, fullPage: true });
    await save(page);
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body).toEqual({ allergies: "Penicillin, nổi mẩn", healthConsent: true });

    await page.getByRole("button", { name: "Không dùng thẻ nữa" }).click();
    await expect(page.getByText("Mã thẻ và nơi đăng ký sẽ bị xóa khỏi hồ sơ khi bạn bấm Lưu thay đổi.")).toBeVisible();
    await page.getByRole("button", { name: "Giữ thẻ" }).click();
    await expect(page.getByLabel(/^Mã thẻ BHYT/)).toHaveValue("DN4010123456789");
    await page.getByRole("button", { name: "Không dùng thẻ nữa" }).click();
    await page.getByRole("button", { name: "Xóa thẻ" }).click();
    await expect(page.getByRole("button", { name: "Thêm thẻ BHYT" })).toBeVisible();
    await save(page);
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1].body).toMatchObject({ hasBHYT: false, healthInsuranceCode: null, registeredHospital: null });
    expect(await noOverflow(page)).toBe(true);
  });

  test(`người thân: nhắc mục thiếu, thêm người gửi đủ ngày sinh và giới tính ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const sent = await open(page, "/tai-khoan/ho-so/nguoi-than/d1");
    await expect(page.getByText("Còn thiếu ngày sinh, giới tính.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Nguyễn Bé Mẫu.*Đủ thông tin/ })).toBeVisible();
    await page.getByRole("button", { name: "Bổ sung ngay" }).click();
    await page.getByLabel("Giới tính").selectOption("FEMALE");
    await expect(page.getByText("Còn thiếu ngày sinh.")).toBeVisible();
    await page.getByRole("button", { name: "Thêm thẻ BHYT" }).click();
    await save(page);
    expect(sent).toHaveLength(0);
    await page.getByLabel(/^Mã thẻ BHYT/).fill("HT3790123456789");
    if (shot) await page.screenshot({ path: `${shot}/ho-so-nguoi-than-${width}.png`, fullPage: true });
    await save(page);
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].body).toEqual({ gender: "FEMALE", hasBHYT: true, healthInsuranceCode: "HT3790123456789" });

    await page.getByRole("button", { name: "Thêm người thân" }).click();
    const form = page.locator("form").filter({ hasText: "Thẻ BHYT, dị ứng, CCCD thêm sau." });
    await form.getByLabel("Họ và tên").fill("Lê Văn Mẫu");
    await form.getByLabel("Giới tính").selectOption("MALE");
    await form.getByLabel(/Tôi có quyền cung cấp thông tin/).check();
    if (shot) await page.screenshot({ path: `${shot}/ho-so-them-nguoi-${width}.png` });
    await form.getByRole("button", { name: "Lưu hồ sơ" }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toMatchObject({ method: "POST", body: { fullName: "Lê Văn Mẫu", relationship: "CHILD", gender: "MALE", hasBHYT: false, consentConfirmed: true } });
    expect(await noOverflow(page)).toBe(true);
  });
}
