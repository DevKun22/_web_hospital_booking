import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Khung giờ nhận nhiều người: thấy số chỗ còn lại và số thứ tự. Hẹn tái khám: bác sĩ ghi ngày, người khám đặt lại từ lời hẹn.
test.describe.configure({ timeout: 120_000 });

const fixture = JSON.parse(readFileSync(path.join(__dirname, "fixtures", "bootstrap.json"), "utf8")) as { data: { doctors: { id: string; department: { id: string }; user: { fullName: string } }[] } };
const [doctor] = fixture.data.doctors;
const day = (n: number) => new Date(Date.now() + 7 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const RECORD = "33333333-3333-4333-8333-333333333333";

const look = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
};

const sharedSlots = (page: Page) =>
  page.route("**/api/v1/doctors/*/available-slots?*", (route) => {
    const date = `${new URL(route.request().url()).searchParams.get("date")}T00:00:00.000Z`;
    return route.fulfill({
      json: {
        success: true,
        data: [
          { id: "s8", date, startTime: "08:00", endTime: "09:00", capacity: 4, remaining: 2, nextSeat: { queueNumber: 3, startTime: "08:30", endTime: "08:45" } },
          { id: "s9", date, startTime: "09:00", endTime: "10:00", capacity: 4, remaining: 4, nextSeat: { queueNumber: 1, startTime: "09:00", endTime: "09:15" } },
        ],
      },
    });
  });

for (const width of [390, 1280]) {
  test(`chọn khung giờ thấy số chỗ còn lại và số thứ tự ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await sharedSlots(page);
    await page.goto(`/dat-lich?departmentId=${doctor.department.id}&doctorId=${doctor.id}&date=${day(2)}&browseSlots=1`);
    const slot = page.getByRole("radio", { name: /08:00–09:00/ });
    await expect(slot).toContainText("Còn 2/4 chỗ");
    await slot.click();
    await expect(page.getByText(/số 3, khám khoảng 08:30/i).first()).toBeVisible();
    await look(page, `kg-chon-${width}`);
  });

  test(`lời hẹn tái khám mở đặt lịch điền sẵn ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await sharedSlots(page);
    await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
    await page.route(/\/portal\/lich-hen\/xong$/, (route) =>
      route.fulfill({
        json: {
          success: true,
          data: {
            id: "xong", bookingCode: "BK-THU-01", status: "COMPLETED", patientName: "Người Khám Thử", dependentProfileId: null, appointmentDate: `${day(-1)}T00:00:00.000Z`, startTime: "08:30", endTime: "08:45", queueNumber: 3,
            reason: null, estimatedPrice: 300000, finalAmount: 300000, hasBHYT: false, insuranceStatus: null, package: null, facility: null, activeUntil: null, cancelDeadline: null,
            doctor: { id: doctor.id, title: "BS.", specialization: null, user: { fullName: "Bác Sĩ Thử", avatar: null } }, department: { id: doctor.department.id, name: "Khoa thử", slug: null },
            related: { appointmentId: "xong", invoiceId: null, recordId: null, todos: [], links: [] }, guide: { phase: "DONE", message: "Đã khám xong.", action: null, progress: null, preparation: [] },
            followUp: { recordId: RECORD, date: day(5), note: "Mang theo đơn thuốc và kết quả xét nghiệm.", doctor: { id: doctor.id, fullName: "BS. Bác Sĩ Thử", departmentId: doctor.department.id }, patientName: "Người Khám Thử", dependentProfileId: null, appointment: null, canBook: true },
          },
        },
      }),
    );
    await page.goto("/tai-khoan/lich-hen/xong");
    await expect(page.getByRole("heading", { name: /Hẹn tái khám/ })).toBeVisible();
    await look(page, `tk-hen-${width}`);
    await page.getByRole("link", { name: "Đặt lịch tái khám" }).click();
    await expect(page.getByRole("heading", { name: "Chọn ngày và giờ khám" })).toBeVisible({ timeout: 45_000 });
    await page.getByRole("radio", { name: /08:00–09:00/ }).click();
    await look(page, `tk-dat-${width}`);
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByLabel("Họ và tên")).toHaveValue("Nguyễn Thử Nghiệm");
    const sent = page.waitForRequest((request) => request.method() === "POST" && /appointments|dat-lich/.test(request.url()));
    await page.getByRole("button", { name: "Xem lại và đặt lịch" }).click();
    await look(page, `tk-xac-nhan-${width}`);
    await page.getByRole("dialog").getByRole("button", { name: "Đặt lịch", exact: true }).click();
    expect((await sent).postDataJSON()).toMatchObject({ followUpRecordId: RECORD, timeSlotId: "s8" });
  });
}

test("quản trị thấy số người trong khung và cài số người mỗi khung cho ca", async ({ page }) => {
  const cors = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
  const owner = { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử" }, department: { id: "dep", name: "Khoa tổng quát" } };
  const schedule = { id: "c1", doctorId: "d1", dayOfWeek: 1, startTime: "08:00", endTime: "11:00", slotDuration: 60, slotCapacity: 4, isActive: true, facility: null, facilityId: null, doctor: owner };
  const slot = {
    id: "s1", date: "2099-12-24T00:00:00.000Z", startTime: "08:00", endTime: "09:00", status: "AVAILABLE", lockReason: null, capacity: 4, bookedCount: 2, facility: null, doctor: owner,
    appointments: [1, 2].map((n) => ({ id: `a${n}`, bookingCode: `BK${n}`, status: "CONFIRMED", patientName: `Người Khám ${n}`, queueNumber: n, startTime: `08:${n === 1 ? "00" : "15"}` })),
  };
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(route.request().url()).pathname;
    const reply = (data: unknown) => route.fulfill({ json: { success: true, data }, headers: cors });
    const list = (items: unknown[]) => reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 } });
    if (/\/auth\/dashboard\/(me|refresh)$/.test(url)) return reply({ id: "u1", fullName: "Quản trị thử", role: "ADMIN", phone: null, email: null, avatar: null, permissions: ["schedule.view", "schedule.manage", "slot.manage", "slot.view"] });
    if (url.endsWith("/doctor-time-slots")) return list([slot]);
    if (url.endsWith("/doctor-schedules")) return list([schedule]);
    if (url.endsWith("/facilities")) return reply([]);
    if (url.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return list([]);
  });
  await page.goto("/dashboard/schedules");
  const row = page.getByRole("row", { name: /08:00 - 09:00/ });
  await expect(row).toContainText("2/4 người");
  await expect(row).toContainText("1. Người Khám 1, 2. Người Khám 2");
  await look(page, "qt-khung");
  await row.getByRole("cell").first().click();
  await expect(page.getByRole("dialog")).toContainText("Người Khám 2");
  await look(page, "qt-khung-mo");
});
