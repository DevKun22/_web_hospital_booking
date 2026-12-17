import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(readFileSync("e2e/fixtures/bootstrap.json", "utf8")).data;
const response = (items: unknown[], page = 1) => ({ success: true, data: { items, pagination: { page, totalPages: 2, total: 16, limit: 8 }, filters: { departments: fixture.departments }, summary: { packageCount: 1, minPrice: 455000, maxPrice: 455000 } } });

for (const kind of ["doctors", "packages"] as const) {
  const path = kind === "doctors" ? "/bac-si" : "/goi-kham";
  const pageParam = kind === "doctors" ? "page" : "trang";
  test(`${kind}: URL đồng bộ, dữ liệu cũ bị khóa, lỗi có thử lại và không hiện rỗng sai`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    let mode = "ok";
    let release: (() => void) | undefined;
    await page.route(`**/api/v1/${kind}/catalog?*`, async route => {
      if (mode === "slow") await new Promise<void>(resolve => { release = resolve; });
      if (mode === "error") return route.fulfill({ status: 503, json: { success: false, message: "Tạm gián đoạn danh sách" } });
      const url = new URL(route.request().url());
      const pageNumber = Number(url.searchParams.get("page") || 1);
      const items = kind === "doctors" ? fixture.doctors : fixture.packages;
      return route.fulfill({ json: response(pageNumber > 2 ? [] : items, pageNumber) });
    });
    await page.goto(path);
    const results = page.locator(kind === "doctors" ? "#doctor-results" : "#package-results");
    await expect(results.getByRole("heading").first()).toBeVisible();
    mode = "slow";
    await page.getByRole("search").getByRole("textbox").fill("da");
    await page.getByRole("search").getByRole("button", { name: "Tìm kiếm", exact: true }).click();
    await expect.poll(() => Boolean(release)).toBe(true);
    await expect.poll(() => results.evaluate(el => el.hasAttribute("inert") || Boolean(el.querySelector("[inert]")))).toBe(true);
    mode = "ok"; release!();
    await expect(results.getByRole("heading").first()).toBeVisible();
    await page.evaluate(({ path, pageParam }) => window.history.pushState(null, "", `${path}?search=tim&${pageParam}=2`), { path, pageParam });
    await expect(page.getByRole("search").getByRole("textbox")).toHaveValue("tim");
    await expect.poll(() => results.evaluate(el => el.hasAttribute("inert") || Boolean(el.querySelector("[inert]")))).toBe(false);
    await page.goBack();
    await expect(page.getByRole("search").getByRole("textbox")).toHaveValue("da");
    mode = "error";
    await page.getByRole("search").getByRole("textbox").fill("loi");
    await page.getByRole("search").getByRole("button", { name: "Tìm kiếm", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Tạm gián đoạn danh sách");
    await expect(page.getByText(/Chưa tìm thấy bác sĩ phù hợp|Không tìm thấy gói khám phù hợp/)).toHaveCount(0);
    mode = "ok";
    await page.getByRole("button", { name: "Thử lại", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await page.evaluate(({ path, pageParam }) => window.history.replaceState(null, "", `${path}?${pageParam}=99`), { path, pageParam });
    await expect(page.getByRole("button", { name: "Về trang đầu", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Về trang đầu", exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get(pageParam)).toBeNull();
    if (kind === "packages") await expect(page.getByText(/^Khoảng giá toàn danh mục:/)).toBeVisible();
  });
}

test("bác sĩ: ba giờ gợi ý và xem thêm, thiếu giờ hôm nay không khẳng định hết lịch", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const doctor = structuredClone(fixture.doctors[0]);
  doctor.todayAvailableSlots = ["08:00", "08:30", "09:00"].map((startTime, index) => ({ id: `slot-${index}`, startTime, endTime: "09:30" }));
  const noToday = { ...fixture.doctors[1], todayAvailableSlots: [], nextAvailableSlot: null };
  await page.route("**/api/v1/doctors/catalog?*", route => route.fulfill({ json: response([doctor, noToday]) }));
  await page.goto("/bac-si");
  const results = page.locator("#doctor-results");
  await expect(results.getByText("Giờ gợi ý hôm nay", { exact: true })).toBeVisible();
  await expect(results.getByText("Chưa có giờ gợi ý hôm nay", { exact: true })).toBeVisible();
  await expect(results).not.toContainText(/Còn \d+ giờ hôm nay|Chưa có lịch trống/);
  const slots = results.getByRole("link", { name: /^Đặt giờ.*ngày/ });
  await expect(slots).toHaveCount(3);
  const url = new URL((await slots.nth(2).getAttribute("href"))!, "http://localhost");
  expect(url.searchParams.get("doctorId")).toBe(doctor.id);
  expect(url.searchParams.get("timeSlotId")).toBe("slot-2");
  const more = results.getByRole("link", { name: /^Xem thêm lịch/ });
  await expect(more).toHaveText("Xem thêm");
  for (const width of [320, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const layout = await more.evaluate(link => {
      const range = document.createRange();
      range.selectNodeContents(link);
      const chip = link.getBoundingClientRect();
      const row = link.parentElement!.getBoundingClientRect();
      return {
        lines: range.getClientRects().length,
        fits: chip.left >= row.left && chip.right <= row.right + 1,
      };
    });
    expect(layout, `chiều rộng màn hình ${width}px`).toEqual({ lines: 1, fits: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("gói khám: đích UUID mở được trang chi tiết thật", async ({ page }) => {
  const item = { ...fixture.packages[0], slug: null };
  await page.route("**/api/v1/packages/catalog?*", route => route.fulfill({ json: response([item]) }));
  await page.goto("/goi-kham");
  const link = page.getByRole("heading", { name: item.name, exact: true }).getByRole("link");
  await expect(link).toHaveAttribute("href", `/goi-kham/${item.id}`);
  await Promise.all([page.waitForURL(`**/goi-kham/${fixture.packages[0].slug || item.id}`, { timeout: 30_000 }), link.click()]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.name);
});

test("bài viết: trang sai có đường về đầu, tìm kiếm giữ chuyên mục và thử lại giữ bộ lọc", async ({ page, request }) => {
  await page.goto("/kien-thuc?page=1.5");
  await expect(page.getByRole("heading", { name: "Chuẩn bị trước buổi khám đầu tiên", exact: true })).toBeVisible();
  await page.goto("/kien-thuc?page=99&category=Chu%E1%BA%A9n%20b%E1%BB%8B%20kh%C3%A1m");
  const first = page.getByRole("link", { name: "Về trang đầu", exact: true });
  expect(new URL((await first.getAttribute("href"))!, "http://localhost").searchParams.get("category")).toBe("Chuẩn bị khám");
  await first.click();
  await expect(page.getByRole("search").locator('input[name="category"]')).toHaveValue("Chuẩn bị khám");
  await request.post("http://127.0.0.1:4100/__control", { data: { articleMode: "unavailable" } });
  try {
    await page.goto("/kien-thuc?q=kiem-tra-loi");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Chưa tải được danh sách bài viết");
    await request.post("http://127.0.0.1:4100/__control", { data: { articleMode: "ok" } });
    await page.getByRole("button", { name: "Thử lại", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("search").getByRole("textbox")).toHaveValue("kiem-tra-loi");
  } finally {
    await request.post("http://127.0.0.1:4100/__control", { data: { articleMode: "unavailable" } });
  }
});
