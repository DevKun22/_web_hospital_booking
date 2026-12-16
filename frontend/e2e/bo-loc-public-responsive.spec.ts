import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const bootstrap = JSON.parse(readFileSync("e2e/fixtures/bootstrap.json", "utf8")).data;
const departments = bootstrap.departments.map((item: { id: string; name: string }, index: number) =>
  index === 0 ? { ...item, name: "Khoa cơ xương khớp và phục hồi chức năng chuyên sâu" } : item,
);
const catalogs = [
  { path: "/chuyen-khoa", endpoint: "departments", items: departments },
  { path: "/bac-si", endpoint: "doctors", items: bootstrap.doctors },
  { path: "/goi-kham", endpoint: "packages", items: bootstrap.packages },
];

async function expectUsableFilters(page: Page, width: number) {
  const form = page.getByRole("main").getByRole("search");
  const input = form.locator("input");
  const fields = [input, ...await form.getByRole("combobox").all()];
  const formBox = await form.boundingBox();
  expect(formBox).not.toBeNull();
  const boxes = [];
  for (const field of fields) {
    await expect(field).toBeVisible();
    const box = await field.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(formBox!.x - 1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(formBox!.x + formBox!.width + 1);
    boxes.push(box!);
  }
  expect(boxes[0].width).toBeGreaterThanOrEqual(width >= 1280 ? 320 : 250);
  if (width < 1280) {
    expect(boxes[0].width).toBeGreaterThanOrEqual(formBox!.width - 1);
    for (const box of boxes.slice(1)) expect(box.y).toBeGreaterThanOrEqual(boxes[0].y + boxes[0].height);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(overlapX > 1 && overlapY > 1, `Điều khiển ${i} chồng điều khiển ${j}`).toBe(false);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("chuyên khoa: thẻ gọn giữ lưới và phân trang cuộn đúng kết quả khi giảm chuyển động", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/departments/catalog?*", route => {
    const currentPage = Number(new URL(route.request().url()).searchParams.get("page") || 1);
    return route.fulfill({ json: { success: true, data: {
      items: Array.from({ length: 8 }, (_, index) => ({ ...departments[index % departments.length], id: `department-${index}`, name: `Chuyên khoa ${currentPage}-${index + 1}` })),
      pagination: { page: currentPage, totalPages: 2, total: 16, limit: 8 },
    } } });
  });
  await page.goto("/chuyen-khoa");
  const results = page.locator("#department-results");
  await expect(results.getByRole("heading").first()).toHaveText("Chuyên khoa 1-1");
  const first = results.locator("ul > li").first();
  expect((await first.boundingBox())!.height).toBeLessThan(330);
  expect(await results.locator("ul").first().evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(1);
  await page.evaluate(() => {
    const original = window.scrollTo.bind(window);
    window.scrollTo = ((options: ScrollToOptions) => {
      document.documentElement.dataset.testScrollBehavior = options.behavior;
      original(options);
    }) as typeof window.scrollTo;
  });
  await page.getByRole("button", { name: "Trang sau", exact: true }).click();
  await expect(results.getByRole("heading").first()).toHaveText("Chuyên khoa 2-1");
  await expect.poll(() => new URL(page.url()).searchParams.get("page")).toBe("2");
  expect(await page.locator("html").getAttribute("data-test-scroll-behavior")).toBe("instant");
  await expect.poll(() => results.evaluate(el => {
    const bar = el.previousElementSibling!;
    const offset = bar.getBoundingClientRect().height + parseFloat(getComputedStyle(bar).top) + 12;
    return Math.abs(el.getBoundingClientRect().top - offset);
  })).toBeLessThan(2);
});

for (const width of [390, 640, 768, 1024, 1280, 1440]) {
  for (const catalog of catalogs) {
    test(`${catalog.path}: bộ lọc đủ rộng, không chồng và vẫn hoạt động ở ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route("**/api/v1/departments", route => route.fulfill({ json: { success: true, data: departments } }));
      await page.route(`**/api/v1/${catalog.endpoint}/catalog?*`, route => route.fulfill({
        json: {
          success: true,
          data: {
            items: catalog.items,
            filters: { departments },
            pagination: { page: 1, totalPages: 1, total: catalog.items.length, limit: 12 },
            summary: { minPrice: 0, maxPrice: 1000000 },
          },
        },
      }));
      await page.goto(catalog.path);
      const form = page.getByRole("main").getByRole("search");
      const department = form.getByRole("combobox", { name: "Chuyên khoa", exact: true });
      if (catalog.endpoint !== "departments") {
        await expect(department.locator("option")).toHaveCount(departments.length + 1);
        await department.selectOption(departments[0].id);
        const key = catalog.endpoint === "doctors" ? "departmentId" : "chuyen-khoa";
        await expect.poll(() => new URL(page.url()).searchParams.get(key)).toBe(departments[0].id);
      }
      await expectUsableFilters(page, width);
      const input = form.locator("input");
      await input.fill("da");
      await form.getByRole("button", { name: "Tìm kiếm", exact: true }).click();
      await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBe("da");
      await expectUsableFilters(page, width);
      if (catalog.path === "/bac-si" && [390, 768, 1280].includes(width)) {
        await page.screenshot({ path: testInfo.outputPath("bo-loc-bac-si.png") });
      }
      await form.locator("..").getByRole("button", { name: "Xóa lọc", exact: true }).click();
      await expect(input).toHaveValue("");
      await expect.poll(() => new URL(page.url()).searchParams.get("search")).toBeNull();
      await expectUsableFilters(page, width);
    });
  }
}

