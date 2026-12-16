import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(readFileSync("e2e/fixtures/bootstrap.json", "utf8"));
const refreshContent = (page: Page) => page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", {
  key: "hospital-booking:public-content-updated", newValue: String(Date.now()),
})));

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`bốn section trang chủ: bố cục và liên kết đủ chỗ ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    await expect(page.locator("#home-title")).toHaveText("Đặt lịch khám trực tuyến, biết trước giờ trống và chi phí");
    await expect(page.locator("#quy-trinh ol > li")).toHaveCount(4);
    await expect(page.locator("#kien-thuc article")).toHaveCount(4);
    await expect(page.locator("#kien-thuc").getByRole("link", { name: "Tất cả bài viết", exact: true })).toHaveAttribute("href", "/kien-thuc");
    await expect(page.locator("#kien-thuc").getByRole("link", { name: "Chuẩn bị khám", exact: true })).toHaveAttribute("href", "/kien-thuc?category=Chu%E1%BA%A9n%20b%E1%BB%8B%20kh%C3%A1m");
    for (const id of ["chuyen-khoa", "bac-si", "goi-kham", "kien-thuc"]) {
      const section = page.locator(`#${id}`);
      await expect(section).toBeVisible();
      const box = await section.boundingBox();
      const cards = await section.locator("article, li > a").evaluateAll(elements => elements.map(el => {
        const rect = el.getBoundingClientRect(); return { left: rect.left, right: rect.right };
      }));
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards) {
        expect(card.left).toBeGreaterThanOrEqual(box!.x - 1);
        expect(card.right).toBeLessThanOrEqual(box!.x + box!.width + 1);
      }
    }
    const doctorList = page.locator("#bac-si > div > ul");
    const departmentColumns = await page.locator("#chuyen-khoa ul").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    expect(departmentColumns).toBe(width < 768 ? 2 : 4);
    const departmentHeight = await page.locator("#chuyen-khoa ul > li > a").first().evaluate(el => el.getBoundingClientRect().height);
    expect(departmentHeight).toBeLessThan(280);
    const doctorColumns = await doctorList.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    expect(doctorColumns).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("giờ gợi ý chuyển đúng bác sĩ, khoa, ngày và slot vào đặt lịch", async ({ page }) => {
  const updated = structuredClone(fixture);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const doctor = updated.data.doctors[0];
  doctor.todayAvailableSlots = [{ id: "slot-0800", startTime: "08:00", endTime: "08:30" }, { id: "slot-0830", startTime: "08:30", endTime: "09:00" }];
  await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await refreshContent(page);
  const card = page.locator("#bac-si article").first();
  const slot = card.getByRole("link", { name: /^Đặt giờ 08:30/ });
  await expect(slot).toBeVisible();
  const href = new URL((await slot.getAttribute("href"))!, "http://localhost");
  expect(Object.fromEntries(href.searchParams)).toEqual({ departmentId: doctor.department.id, doctorId: doctor.id, date: today, timeSlotId: "slot-0830" });
  await expect(card).not.toContainText(/Còn \d+ giờ/);
  await expect(card).toContainText("Phí khám dự kiến");
  await slot.click();
  await expect(page).toHaveURL(/\/dat-lich\?/);
  await expect(page.getByRole("radiogroup", { name: "Bác sĩ", exact: true }).getByRole("radio", { checked: true })).toHaveAccessibleName(new RegExp(doctor.user.fullName));
});

test("cấu hình và tên dài: giữ hero, ẩn đúng mục, không tự gắn nhãn nổi bật", async ({ page }) => {
  const updated = structuredClone(fixture);
  updated.data.homeConfig.sections.doctors.enabled = false;
  updated.data.homeConfig.sections.departments.limit = 1;
  updated.data.departments[0].name = "Chuyên khoa cơ xương khớp và phục hồi chức năng chuyên sâu";
  updated.data.packages = updated.data.packages.map((item: object) => ({ ...item, isPopular: false }));
  await page.setViewportSize({ width: 320, height: 900 });
  await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await refreshContent(page);
  await expect(page.locator("#bac-si")).toHaveCount(0);
  await expect(page.locator("#chuyen-khoa ul > li > a")).toHaveCount(1);
  await expect(page.locator("#goi-kham").getByText("Nổi bật", { exact: true })).toHaveCount(0);
  await expect(page.locator("#home-title")).toHaveText("Đặt lịch khám trực tuyến, biết trước giờ trống và chi phí");
  await expect(page.locator("#quy-trinh ol > li")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("chuyên khoa: hover nâng thẻ, nội dung giữ nguyên và tôn trọng giảm chuyển động", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const card = page.locator("#chuyen-khoa ul > li > a").first();
  const text = await card.innerText();
  await card.hover();
  await expect.poll(() => card.evaluate(el => getComputedStyle(el).transform)).not.toBe("none");
  expect(await card.innerText()).toBe(text);
  await expect(card.getByText("Xem chuyên khoa", { exact: true })).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => card.evaluate(el => getComputedStyle(el).transform)).toBe("none");
  await card.focus();
  await expect(card).toBeFocused();
  await expect(page.locator("#chuyen-khoa").getByRole("button", { name: "Hỏi Kun để được gợi ý", exact: true })).toBeVisible();
});

test("bài chính, bài phụ và gói khám giữ đích chi tiết", async ({ page }) => {
  await page.goto("/");
  const article = page.locator("#kien-thuc").getByRole("link", { name: "Chuẩn bị trước buổi khám đầu tiên", exact: true });
  await expect(article).toHaveAttribute("href", "/kien-thuc/chuan-bi-truoc-kham");
  await expect(page.locator("#goi-kham article").first().getByRole("link")).toHaveAttribute("href", `/goi-kham/${fixture.data.packages[0].slug || fixture.data.packages[0].id}`);
  // Next dev biên dịch trang chi tiết ở lần truy cập đầu; chờ điều hướng, sau đó vẫn kiểm tra nội dung thực.
  await Promise.all([page.waitForURL(/\/kien-thuc\/chuan-bi-truoc-kham$/, { timeout: 30_000 }), article.click()]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chuẩn bị trước buổi khám đầu tiên");
});
