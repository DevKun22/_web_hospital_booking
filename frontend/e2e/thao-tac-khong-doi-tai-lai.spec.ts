import { expect, test } from "@playwright/test";

// Mở khóa khung giờ: bấm hai lần chỉ gửi một yêu cầu, và trạng thái đổi ngay cả khi danh sách tải lại rất chậm.
test.describe.configure({ timeout: 60_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };

test("mở khóa khung giờ: không gửi trùng, đổi trạng thái ngay không đợi tải lại", async ({ page }) => {
  const slot = {
    id: "s1", date: "2099-12-24T00:00:00.000Z", startTime: "08:00", endTime: "08:30", status: "LOCKED", lockReason: "Bận họp", capacity: 1, bookedCount: 0, appointments: [], facility: null,
    doctor: { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử" }, department: { id: "dep", name: "Khoa tổng quát" } },
  };
  let unlocks = 0;
  let answer = () => {};
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") {
      return reply({ id: "u1", fullName: "Nhân viên thử", role: "ADMIN", phone: null, email: null, avatar: null, permissions: ["schedule.view", "schedule.manage", "slot.manage", "slot.view"] });
    }
    if (path === "/dashboard/doctor-time-slots/s1/unlock") {
      unlocks += 1;
      await new Promise<void>((resolve) => { answer = resolve; });
      return reply({ ...slot, status: "AVAILABLE", lockReason: null });
    }
    if (path === "/dashboard/doctor-time-slots") {
      // Sau khi mở khóa, lượt tải lại không bao giờ xong: giao diện vẫn phải đúng.
      if (unlocks > 0) return;
      return reply({ items: [slot], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    }
    if (path === "/dashboard/facilities") return reply([]);
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });

  await page.goto("/dashboard/schedules");
  await page.getByRole("cell", { name: /08:00 - 08:30/ }).click();
  const unlock = page.getByRole("button", { name: "Mở khóa" });
  await unlock.dblclick();
  await expect(unlock).toBeDisabled();
  answer();
  await expect(page.getByText("Đã mở khóa khung giờ")).toBeVisible();
  await expect(unlock).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Khóa khung giờ" })).toBeEnabled();
  expect(unlocks).toBe(1);
});
