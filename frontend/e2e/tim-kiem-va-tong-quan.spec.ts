import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 60_000 });

const doctor = (index: number) => ({ id: `d${index}`, type: "doctor", title: `BS. Tâm ${index}`, description: "Tim mạch", url: `/bac-si/tam-${index}`, imageUrl: null, departmentName: "Tim mạch", price: null, score: 1 });

const mockSearch = async (page: Page) => {
  let release: () => void = () => undefined;
  const slow = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/search?*", async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    if (q === "tâm chậm") await slow;
    const items = q.startsWith("tâm") ? [1, 2, 3, 4].map(doctor) : [];
    await route.fulfill({ json: { success: true, data: { items, totals: items.length ? { doctor: 11 } : {}, source: "postgres" } } });
  });
  return () => release();
};

// Lần dựng đầu của máy phát triển chậm, nút có thể hiện trước khi trang nhận thao tác; bấm tới khi khung mở.
const openSearch = (page: Page) =>
  expect(async () => {
    const button = page.locator("header").first().getByRole("button", { name: "Tìm bác sĩ, chuyên khoa, gói khám" });
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click({ timeout: 2000 });
    await expect(page.locator("#public-header-search")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 40_000 });

test("máy tính: giữ kết quả cũ khi gõ tiếp, xem cả danh sách, nhớ từ vừa tìm", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const release = await mockSearch(page);
  await page.goto("/");
  const field = page.locator("#public-header-search").getByRole("searchbox");
  // Trang chủ không có ô tìm riêng; mọi lượt tìm đi qua khung ở thanh đầu trang.
  await expect(page.locator("main").getByRole("searchbox")).toHaveCount(0);
  await openSearch(page);
  await field.fill("tâm");
  const first = page.getByRole("link", { name: /BS\. Tâm 1/ });
  await expect(first).toBeVisible();
  await page.getByRole("button", { name: "Bác sĩ 11" }).click();
  await expect(page.getByRole("link", { name: "Xem tất cả 11 kết quả" })).toHaveAttribute("href", /type=doctor/);
  await expect(first).toContainText("T1");
  await field.fill("tâm chậm");
  await page.waitForTimeout(700);
  await expect(first).toBeVisible();
  release();
  await field.fill("tâm");
  await page.getByRole("link", { name: "Xem tất cả 11 kết quả" }).click();
  await page.waitForURL(/tim-kiem/);
  await expect(page.locator("main").getByRole("button", { name: "Bác sĩ 11" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await openSearch(page);
  await expect(page.getByRole("region", { name: "Tìm gần đây" }).getByRole("button", { name: "tâm", exact: true })).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/khung-moi.png` });
  await page.getByRole("button", { name: "Xóa “tâm” khỏi tìm gần đây" }).click();
  await expect(page.getByRole("region", { name: "Tìm gần đây" })).toBeHidden();
});

test("điện thoại: nút tìm mở khung tìm toàn màn hình, không thấy thì hỏi Kun", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSearch(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("header").first().getByRole("button", { name: "Tìm bác sĩ, chuyên khoa, gói khám" }).click();
  const panel = page.locator("#public-header-search");
  await expect(panel).toBeVisible();
  const input = panel.locator("input");
  await expect(input).toBeFocused();
  await page.screenshot({ path: `${process.env.SHOT_DIR ?? info.outputDir}/tim-chua-go.png` });
  await input.fill("zzzz");
  await expect(panel.getByText("Không tìm thấy “zzzz”")).toBeVisible();
  await expect(panel.getByRole("button", { name: /Kun/ })).toBeVisible();
  await page.screenshot({ path: `${process.env.SHOT_DIR ?? info.outputDir}/tim-khong-thay.png` });
  // Chỉ còn một dấu X (đóng khung); xóa chữ là nút ghi chữ, bấm xong gõ tiếp được ngay.
  const clear = panel.getByRole("button", { name: "Xóa từ khóa tìm kiếm" });
  await expect(clear).toHaveText("Xóa");
  await clear.click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(clear).toBeHidden();
});

test("nút tìm ở trang chủ tự nở lặp lại, không đẩy mục khác; đã bấm tìm thì thôi nở", async ({ page }) => {
  await page.setViewportSize({ width: 1520, height: 800 });
  await page.goto("/");
  const button = page.locator("header").first().getByRole("button", { name: "Tìm bác sĩ, chuyên khoa, gói khám" });
  const book = page.locator("header").first().getByRole("link", { name: "Đặt lịch khám" });
  const before = await book.boundingBox();
  await expect(button).toHaveAttribute("data-wide", "true", { timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(await book.boundingBox()).toEqual(before);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/tim-no.png` });
  await expect(button).toHaveAttribute("data-wide", "false", { timeout: 6_000 });
  await expect(button).toHaveAttribute("data-wide", "true", { timeout: 15_000 });
  await button.hover();
  await expect(button).toHaveAttribute("data-wide", "true");
  await button.click();
  await expect(page.locator("#public-header-search")).toBeVisible();
  await page.mouse.move(5, 700);
  await page.reload();
  await page.waitForTimeout(4000);
  await expect(button).toHaveAttribute("data-wide", "false");
});

test("nút tìm nở hết khoảng trống tới sát mục bên trái, không che mục nào", async ({ page }) => {
  for (const width of [390, 768, 1440, 1520, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const header = page.locator("header").first();
    const button = header.getByRole("button", { name: "Tìm bác sĩ, chuyên khoa, gói khám" });
    await expect(button).toHaveAttribute("data-wide", "true", { timeout: 15_000 });
    await page.waitForTimeout(500);
    const gap = await button.evaluate((item) => {
      const pill = item.querySelector(".search-peek__pill")!.getBoundingClientRect();
      const edges = [...item.closest("header")!.querySelectorAll("a, button")].map((other) => other.getBoundingClientRect()).filter((box) => box.width && box.right <= item.getBoundingClientRect().left + 1).map((box) => box.right);
      return pill.left - Math.max(...edges);
    });
    expect(gap, `${width}px`).toBeGreaterThanOrEqual(8);
    expect(gap, `${width}px`).toBeLessThan(10);
    if (process.env.SHOT_DIR) await header.screenshot({ path: `${process.env.SHOT_DIR}/no-het-${width}.png` });
  }
});

const appointment = (id: string, status: string, day: number) => {
  const date = new Date(Date.now() + day * 86_400_000);
  return {
    id, bookingCode: `HB-${id}`, status, appointmentDate: date.toISOString(), startTime: "09:00", endTime: "09:30", patientName: "Nguyễn Thử", activeUntil: new Date(date.getTime() + 3_600_000).toISOString(),
    dependentProfileId: null, doctor: { id: "x", title: "BS.", user: { fullName: "Lê Tâm", avatar: null } }, department: { id: "k", name: "Tim mạch", slug: "tim-mach" }, facility: null, package: null,
  };
};
const overview = {
  upcoming: { total: 1, items: [appointment("a1", "CONFIRMED", 2)] },
  todos: [
    { kind: "PAY", title: "Cần thanh toán (2 hóa đơn)", detail: "Mở danh sách để xem từng hóa đơn", amount: 250000, target: { kind: "invoice", id: null } },
    { kind: "RESULT", title: "Có kết quả khám mới", detail: "Của Nguyễn Thử · HS-1", amount: null, target: { kind: "record", id: "r1" } },
  ],
  lastVisit: { appointment: appointment("a0", "COMPLETED", -3), related: { appointmentId: "a0", todos: [], links: [{ kind: "appointment", id: "a0", label: "Lịch khám", note: "" }, { kind: "record", id: "r1", label: "Kết quả khám", note: "Đã có" }] } },
};

for (const width of [390, 1280]) {
  test(`tổng quan: lịch tới, việc cần làm, lần khám gần nhất ở ${width}px; một phần lỗi không làm mất phần khác`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    let data: unknown = overview;
    await page.route("**/api/nguoi-kham/portal/tong-quan", (route) => route.fulfill({ json: { success: true, data } }));
    await page.goto("/tai-khoan");
    const pay = page.getByRole("link", { name: /Cần thanh toán \(2 hóa đơn\)/ });
    await expect(pay).toContainText("250.000");
    await expect(pay).toHaveAttribute("href", "/tai-khoan/hoa-don");
    const headings = await page.locator("main h2").allTextContents();
    expect(headings.filter((text) => /Lịch khám tiếp theo|Cần làm|Lần khám gần nhất/.test(text))).toEqual(["Lịch khám tiếp theo", "Cần làm", "Lần khám gần nhất"]);
    await expect(page.getByRole("link", { name: /Kết quả khám.*Đã có/ })).toHaveAttribute("href", "/tai-khoan/ho-so-suc-khoe/ket-qua/r1");
    await page.screenshot({ path: info.outputPath("tong-quan.png"), fullPage: true });
    data = { ...overview, todos: null };
    await page.reload();
    await expect(page.getByText("Chưa tải được việc cần làm.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Kết quả khám.*Đã có/ })).toBeVisible();
  });
}

test("trang kết quả: tìm từ mới ở thanh đầu trang thì kết quả đổi theo; bài viết có nhóm riêng; gần đúng thì nói rõ và mời hỏi Kun", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const result = (type: string, title: string, url: string) => ({ id: title, type, title, description: title, url, imageUrl: null, departmentName: null, price: null, score: 1 });
  await page.route("**/search?*", (route) => {
    const near = new URL(route.request().url()).searchParams.get("q") === "huyết áp cao";
    const items = near ? [result("article", "Phòng tăng huyết áp", "/kien-thuc/phong-tang-huyet-ap")] : [result("department", "Khoa mắt", "/chuyen-khoa/khoa-mat")];
    return route.fulfill({ json: { success: true, data: { items, totals: { [items[0].type]: 1 }, near, source: "postgres" } } });
  });
  await page.goto("/tim-kiem?q=mắt");
  const main = page.locator("main");
  await expect(main.getByRole("link", { name: /Khoa mắt/ })).toBeVisible();

  await page.locator("header").getByRole("button", { name: /tìm/i }).first().click();
  const input = page.locator("#public-header-search input");
  await input.fill("huyết áp cao");
  await input.press("Enter");
  await expect(main.getByRole("link", { name: /Phòng tăng huyết áp/ })).toBeVisible();
  await expect(main.getByRole("button", { name: "Bài viết 1" })).toBeVisible();
  await expect(main.getByText("Không có mục khớp đủ, đây là các mục gần nhất.")).toBeVisible();
  await expect(main.locator("mark, strong, em").filter({ hasText: /^huyết áp$/i }).first()).toBeVisible();
  await expect(main.getByRole("button", { name: "Hỏi Kun về “huyết áp cao”" })).toBeVisible();
  await page.screenshot({ path: `${process.env.SHOT_DIR ?? info.outputDir}/tim-gan-dung.png` });
  await page.goBack();
  await expect(main.getByRole("link", { name: /Khoa mắt/ })).toBeVisible();
});
