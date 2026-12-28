import { expect, test } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const money = [17.2, 22.8, 19.7, 21, 22.4, 0.7, 16.3, 22.3, 19.6, 20.7, 19.4, 19.5, 0, 19.8, 20.6, 20.5, 21.3, 22.7, 21.8, 0, 24.7, 23, 16.4, 17.2, 17.9, 0, 0, 1.3];
const visits = [[61, 13], [64, 9], [66, 12], [66, 12], [65, 8], [0, 0], [54, 15], [74, 6], [63, 8], [63, 9], [66, 11], [58, 11], [0, 0], [64, 7], [65, 13], [63, 7], [76, 6], [70, 10], [66, 13], [0, 0], [67, 15], [75, 8], [56, 12], [58, 11], [60, 9], [2, 3], [0, 0], [0, 39]];
const names: [string, number, number][] = [["Khoa tổng quát", 209, 33], ["Khoa tim mạch", 199, 27], ["Khoa nhi", 182, 51], ["Khoa nội tiết", 158, 24], ["Khoa cơ xương khớp", 142, 30], ["Khoa mắt", 141, 35], ["Tai mũi họng", 140, 30], ["Da liễu", 131, 22], ["Khoa sản", 120, 15]];
const overview = {
  range: { from: "2026-12-01", to: "2026-12-28" },
  previousRange: { from: "2026-11-01", to: "2026-11-28" },
  waiting: { unpaidAmount: 5591000, refundAmount: 1348000, today: { total: 28, completed: 2 } },
  current: { collected: 448741900, refunded: 5431000, completed: 1422, cancelled: 160, noShow: 107, people: 875, newPeople: 110, slotsBooked: 1422, slotsOpen: 1134 },
  previous: { collected: 467264300, refunded: 0, completed: 1549, cancelled: 191, noShow: 81 },
  daily: visits.map(([completed, missed], index) => ({ date: `2026-12-${String(index + 1).padStart(2, "0")}`, completed, ...(index === 27 ? { cancelled: 11, noShow: 28 } : { cancelled: missed, noShow: 0 }), collected: money[index] * 1e6 })),
  departments: names.map(([name, completed, missed]) => ({ id: name, name, completed, missed })),
  payments: [{ method: "VNPAY", amount: 205139100 }, { method: "CASH", amount: 122769000 }, { method: "BANK_TRANSFER", amount: 75768900 }, { method: "CARD", amount: 45064900 }],
};

test("tổng quan: số đúng cách tính, đổi biểu đồ, và ô việc mở đúng danh sách", async ({ page }) => {
  const calls: string[] = [];
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(request.url());
    const path = url.pathname.replace("/api/v1", "");
    calls.push(path + url.search);
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh")
      return reply({ id: "u1", fullName: "Người thử", role: "ADMIN", phone: null, email: null, avatar: null, permissions: ["stats.view", "appointment.view", "appointment.front_desk", "invoice.view"] });
    if (path === "/dashboard/statistics/overview")
      return reply(url.searchParams.get("from") === "2026-11-01" ? { ...overview, current: { ...overview.current, collected: 967264300 } } : overview);
    if (path === "/dashboard/statistics/work-counts") return reply({ pendingConfirm: 65, confirmed: 199, inProgress: 0, pendingInvoice: 0, unpaid: 17, paid: 1400, refundPending: 1 });
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });

  await page.clock.setFixedTime(new Date("2026-12-29T03:00:00Z"));
  await page.goto("/dashboard");
  const metrics = page.locator(".ds-kpis");
  await expect(metrics).toContainText("448,7 triệu", { timeout: 60_000 });
  await expect(metrics).toContainText("84,2%");
  await expect(metrics).toContainText("7,0%");
  // Màu luôn có chữ đi kèm: vắng tăng là xấu đi, đổi ít thì gần như cũ; số kỳ trước nằm ngay cạnh.
  const trends = metrics.locator(".ds-trend");
  await expect(trends).toHaveText([/Giảm 4,0% · Gần như cũKỳ trước 467,3 triệu/, /Giảm 8,2% · Xấu điKỳ trước 1\.549/, /Giảm 0,9 điểm · Gần như cũKỳ trước 85,1%/, /Tăng 2,0 điểm · Xấu điKỳ trước 5,0%/]);
  const unusual = page.locator(".ds-notice--warn");
  await expect(unusual).toContainText("Ngày 28/12 không có lượt khám xong: 28 vắng, 11 hủy.");
  await expect(unusual.getByRole("link", { name: "Xem ngày này" })).toHaveAttribute("href", "/dashboard/appointments?date=2026-12-28");
  await expect(page.getByText("so với 01/11 đến 28/11/2026")).toBeVisible();
  await expect(page.locator(".ds-bars .is-bad")).toHaveCount(2);
  expect(calls.filter((call) => call.startsWith("/dashboard/statistics/overview"))).toHaveLength(1);

  if (process.env.SHOT_DIR) {
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${process.env.SHOT_DIR}/tq-${width}.png`, fullPage: true });
    }
  }
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }

  await page.getByRole("button", { name: "Đã thu" }).click();
  await expect(page.getByText("Tính theo ngày nhận tiền")).toBeVisible();
  await expect(page.getByRole("button", { name: /Xuất CSV/ })).toBeVisible();
  // Chọn nhanh một lần bấm; trên lịch bấm ngược thứ tự vẫn đúng; chọn xong bảng tự đóng.
  const asked = (from: string, to: string) => expect.poll(() => calls.some((call) => call.startsWith("/dashboard/statistics/overview") && call.includes(`from=${from}`) && call.includes(`to=${to}`))).toBe(true);
  const picker = page.getByRole("group", { name: "Khoảng thời gian" });
  const popover = page.getByRole("dialog", { name: "Chọn khoảng thời gian" });
  await picker.getByRole("button", { name: /Tháng này/ }).click();
  if (process.env.SHOT_DIR) {
    await popover.getByRole("button", { name: "7 ngày qua" }).hover();
    await page.screenshot({ path: `${process.env.SHOT_DIR}/tq-chon.png` });
  }
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    const node = document.querySelector(".ds-kpis .ds-num")!;
    new MutationObserver(() => seen.push(node.textContent!)).observe(node, { subtree: true, childList: true, characterData: true });
  });
  await popover.getByRole("button", { name: "Tháng trước", exact: true }).click();
  await expect(popover).toHaveCount(0);
  await asked("2026-11-01", "2026-11-30");
  // Số chạy từ giá trị cũ lên giá trị mới, không về 0, không vượt quá.
  await expect(metrics).toContainText("967,3 triệu");
  const seen = (await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).map((text) => Number.parseFloat(text.replace(",", ".")));
  expect(seen.length).toBeGreaterThan(5);
  expect(seen.every((value, index) => value >= 448.7 && value <= 967.3 && (index === 0 || value >= seen[index - 1]))).toBe(true);
  await picker.getByRole("button", { name: /Tháng trước/ }).click();
  await popover.getByRole("button", { name: "20/11/2026" }).click();
  await expect(popover.getByText("bấm tiếp ngày cuối")).toBeVisible();
  await popover.getByRole("button", { name: "05/11/2026" }).click();
  await asked("2026-11-05", "2026-11-20");
  await picker.getByRole("button", { name: "Kỳ trước" }).click();
  await asked("2026-10-20", "2026-11-04");
  await page.setViewportSize({ width: 390, height: 844 });
  await picker.getByRole("button", { name: /20\/10/ }).click();
  const box = (await popover.boundingBox())!;
  expect(box.x >= 0 && box.x + box.width <= 390).toBe(true);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/tq-chon-390.png` });
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("link", { name: /Chờ hoàn tiền/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/invoices$/);
  await expect(page.getByRole("button", { name: /Chờ hoàn tiền/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => calls.some((call) => call.startsWith("/dashboard/invoices?") && call.includes("refundPending=true"))).toBe(true);
  await page.goto("/dashboard/appointments?queue=PENDING_CONFIRM");
  await expect(page.getByRole("button", { name: /Chờ xác nhận/ })).toHaveAttribute("aria-pressed", "true");
});
