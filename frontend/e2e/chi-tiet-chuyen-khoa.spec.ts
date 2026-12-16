import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync("e2e/fixtures/bootstrap.json", "utf8")).data;
const department = data.departments[0];
const path = `/chuyen-khoa/${department.slug}`;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://images.example.test/department.svg", route => route.fulfill({ contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#d9e8f2"/></svg>',
  }));
});

for (const width of [390, 1440]) {
  test(`chi tiết chuyên khoa: giữ bố cục, số lượng đúng và liên kết đúng ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(department.name);
    await expect(page.getByText("2 bác sĩ có lịch", { exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Bác sĩ", exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Gói khám 9", exact: true })).toBeVisible();
    const image = page.getByRole("img", { name: department.name, exact: true });
    await expect(image).toHaveAttribute("width", "800");
    expect((await image.boundingBox())!.height).toBeLessThanOrEqual(321);
    await page.getByRole("tab", { name: "Bác sĩ", exact: true }).click();
    const doctors = page.getByRole("tabpanel", { name: "Bác sĩ", exact: true });
    await expect(doctors).toBeVisible();
    await expect(doctors).toContainText("Giới thiệu 3 bác sĩ · 2 bác sĩ có lịch trống");
    await expect(doctors).not.toContainText("0 năm kinh nghiệm");
    const doctor = doctors.getByRole("link", { name: /Nguyễn Thị Minh An Chuyên Khoa Da Liễu/ });
    await expect(doctor).toBeVisible();
    expect(await doctor.locator("span").filter({ hasText: /^BS.CKII Nguyễn Thị Minh An Chuyên Khoa Da Liễu$/ }).last().evaluate(el => getComputedStyle(el).textOverflow)).not.toBe("ellipsis");
    await expect(doctors.getByRole("link", { name: "Xem tất cả", exact: true })).toHaveAttribute("href", `/bac-si?departmentId=${department.id}`);
    await page.getByRole("tab", { name: "Gói khám 9", exact: true }).click();
    const packages = page.getByRole("tabpanel", { name: "Gói khám 9", exact: true });
    await expect(packages).toContainText("3 hạng mục trong gói");
    await expect(packages.getByRole("link", { name: data.packages[0].name, exact: true })).toHaveAttribute("href", `/goi-kham/${data.packages[0].id}`);
    await expect(packages.getByRole("link", { name: "Xem tất cả", exact: true })).toHaveAttribute("href", `/goi-kham?chuyen-khoa=${department.id}`);
    await expect(packages.getByRole("link", { name: "Chọn gói", exact: true })).toHaveAttribute("href", `/dat-lich?departmentId=${department.id}&packageId=${data.packages[0].id}`);
    if (width > 1023) {
      await page.evaluate(() => window.addEventListener("public-chatbot:open", event => {
        document.documentElement.dataset.kunAction = JSON.stringify((event as CustomEvent).detail);
      }, { once: true }));
      await page.getByRole("button", { name: "Hỏi Kun về chuyên khoa này", exact: true }).click();
      const action = JSON.parse((await page.locator("html").getAttribute("data-kun-action"))!);
      expect(action.type).toBe("VIEW_DEPARTMENT");
      expect(action.payload).toMatchObject({ departmentId: department.id, departmentName: department.name });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("tab: mở từ hash, bàn phím và giữ neo nội dung không trùng", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${path}#goi-kham`);
  await expect(page.getByRole("tab", { name: "Gói khám 9", exact: true })).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: "Gói khám 9", exact: true });
  await expect.poll(() => panel.evaluate(el => {
    const bar = el.parentElement!.querySelector('[role="tablist"]')!;
    return el.getBoundingClientRect().top - parseFloat(getComputedStyle(bar).top) - bar.getBoundingClientRect().height;
  })).toBeGreaterThanOrEqual(10);
  await page.getByRole("tab", { name: "Gói khám 9", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Bác sĩ", exact: true })).toBeFocused();
  await page.goto("/chuyen-khoa/chuyen-khoa-neo#bac-si");
  await expect(page.getByRole("tab", { name: "Giới thiệu", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("section#bac-si")).toBeVisible();
  const ids = await page.locator("[id]").evaluateAll(elements => elements.map(el => el.id));
  expect(new Set(ids).size).toBe(ids.length);
  await page.getByRole("tab", { name: "Bác sĩ", exact: true }).click();
  await expect(page).toHaveURL(/#tab%3Abac-si$/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Bác sĩ", exact: true })).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => { window.location.hash = "%E0%A4%A"; });
  await expect(page.getByRole("tablist")).toBeVisible();
  expect(errors).toEqual([]);
});

test("giới thiệu dự phòng và trạng thái chưa có bác sĩ/gói không để tab trống", async ({ page }) => {
  await page.goto("/chuyen-khoa/chuyen-khoa-rong");
  await expect(page.getByRole("tabpanel", { name: "Giới thiệu", exact: true })).toContainText(department.description);
  await page.getByRole("tab", { name: "Bác sĩ", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "Bác sĩ", exact: true })).toContainText("Chưa có bác sĩ hiển thị");
  await page.getByRole("tab", { name: "Gói khám 0", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "Gói khám 0", exact: true })).toContainText("Chưa có gói khám riêng");
});

test("chọn gói từ chuyên khoa giữ đúng khoa và gói trong đặt lịch", async ({ page }) => {
  await page.goto(`${path}#goi-kham`);
  await Promise.all([
    page.waitForURL(/\/dat-lich\?/, { timeout: 30_000 }),
    page.getByRole("tabpanel", { name: "Gói khám 9", exact: true }).getByRole("link", { name: "Chọn gói", exact: true }).click(),
  ]);
  await expect(page.getByRole("combobox", { name: "Chuyên khoa", exact: true })).toHaveValue(department.id);
  await expect(page.getByRole("radiogroup", { name: "Gói khám", exact: true }).getByRole("radio", { checked: true })).toHaveAccessibleName(new RegExp(data.packages[0].name));
});

test("404 thật và API tạm gián đoạn được phân biệt, có thể thử lại", async ({ page, request }) => {
  await page.goto("/chuyen-khoa/khong-ton-tai");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Không tìm thấy trang");
  await request.post("http://127.0.0.1:4100/__control", { data: { departmentMode: "unavailable" } });
  try {
    await page.goto("/chuyen-khoa/chuyen-khoa-loi");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chưa tải được thông tin chuyên khoa");
    await request.post("http://127.0.0.1:4100/__control", { data: { departmentMode: "ok" } });
    await page.getByRole("button", { name: "Thử lại", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(department.name);
  } finally {
    await request.post("http://127.0.0.1:4100/__control", { data: { departmentMode: "unavailable" } });
  }
});
