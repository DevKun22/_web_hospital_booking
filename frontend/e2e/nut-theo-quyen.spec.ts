import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Màn Lịch hẹn chỉ hiện nút mà người đang đăng nhập bấm được.
const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const doctor = { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử" } };
const visit = (id: string, status: string, patientName: string) => ({
  id, bookingCode: `BK-${id}`, patientName, patientPhone: "0900000000", patientEmail: null, status, appointmentDate: "2026-12-28T00:00:00.000Z", startTime: "08:00", endTime: "08:30",
  hasBHYT: false, doctor, department: { id: "dep", name: "Khoa tổng quát" }, package: null, invoice: null, createdAt: "2026-12-24T07:00:00.000Z", updatedAt: "2026-12-24T07:00:00.000Z",
});
const visits = [visit("den", "CHECKED_IN", "Người Đã Đến"), visit("kham", "IN_PROGRESS", "Người Đang Khám")];

async function open(page: Page, role: string, permissions: string[]) {
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") return reply({ id: "u1", fullName: "Người thử", role, phone: null, email: null, avatar: null, permissions });
    const one = visits.find((item) => path === `/dashboard/appointments/${item.id}`);
    if (one) return reply(one);
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    const items = path === "/dashboard/appointments" ? visits : [];
    return reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } });
  });
  await page.goto("/dashboard/appointments");
  await expect(page.getByText("Người Đang Khám").first()).toBeVisible({ timeout: 60_000 });
}

test("nhân viên không thấy nút khám và nút hủy lịch đang khám; bác sĩ thấy nút khám", async ({ page }) => {
  await open(page, "STAFF", ["appointment.view", "appointment.front_desk", "appointment.cancel"]);
  await expect(page.getByRole("button", { name: "Bắt đầu khám" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hoàn tất khám" })).toHaveCount(0);
  await page.getByText("Người Đang Khám").first().click();
  await expect(page.getByRole("dialog").getByText("0900000000").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Hủy lịch" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Hồ sơ khám" })).toHaveCount(0);

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await open(page, "DOCTOR", ["appointment.view", "appointment.cancel", "appointment.exam_start", "appointment.exam_finish", "record.view"]);
  await expect(page.getByRole("button", { name: "Bắt đầu khám" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Hoàn tất khám" }).first()).toBeVisible();
});

test("menu lấy mọi số việc bằng một yêu cầu, không gọi riêng từng số", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "GET" && request.url().includes("/api/v1/dashboard/")) calls.push(request.url());
  });
  await open(page, "ADMIN", ["appointment.view", "appointment.front_desk", "invoice.view"]);
  expect(calls.filter((url) => url.endsWith("/dashboard/statistics/work-counts"))).toHaveLength(1);
  expect(calls.filter((url) => /[?&]limit=1(&|$)/.test(url))).toEqual([]);
});
