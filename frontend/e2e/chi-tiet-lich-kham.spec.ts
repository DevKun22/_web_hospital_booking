import { expect, test, type Page } from "@playwright/test";

// Chi tiết lịch khám: mỗi trạng thái một lời nhắc và một nút chính do máy chủ quyết định; phần không còn dùng thì ẩn.
test.describe.configure({ timeout: 120_000 });

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const steps = ["Đặt lịch", "Xác nhận", "Tiếp nhận", "Khám", "Khám xong"];
const base = {
  bookingCode: "BK-THU-01", patientName: "Người Khám Thử", dependentProfileId: null, appointmentDate: `${inDays(2).slice(0, 10)}T00:00:00.000Z`, startTime: "08:00", endTime: "08:30",
  reason: "Đau ngực khi leo cầu thang", estimatedPrice: 300000, finalAmount: 300000, hasBHYT: true, insuranceStatus: "UNCHECKED",
  doctor: { id: "d1", title: "BS.", specialization: null, user: { fullName: "Bác Sĩ Thử", avatar: null } }, department: { id: "k1", name: "Khoa tim mạch", slug: null },
  facility: { name: "Cơ sở Thử", address: "Số 1 đường Thử" }, package: null, activeUntil: inDays(2), cancelDeadline: inDays(1), related: { appointmentId: "x", invoiceId: null, recordId: null, todos: [], links: [] },
};
const visits: Record<string, object> = {
  cho: { ...base, status: "CONFIRMED", reschedule: { remaining: 1, limit: 2, deadline: inDays(1) }, guide: { phase: "WAITING", message: "Còn 2 ngày. Đưa mã khám khi đến quầy tiếp nhận.", action: { kind: "VISIT_CODE", label: "Mã khám", targetId: null }, progress: { steps, current: 1 }, preparation: [{ id: "a", title: "Giấy tờ tùy thân", description: "CCCD còn hiệu lực." }] } },
  den: { ...base, status: "CHECKED_IN", guide: { phase: "AT_CLINIC", message: "Đã tiếp nhận lúc 08:05. Chờ bác sĩ gọi vào khám.", action: null, progress: { steps, current: 2 }, preparation: [] } },
  xong: { ...base, status: "COMPLETED", activeUntil: null, guide: { phase: "DONE", message: "Còn 1 việc: Thanh toán 300.000 đ.", action: { kind: "INVOICE", label: "Mở hóa đơn", targetId: "i1" }, progress: null, preparation: [] } },
  huy: { ...base, status: "CANCELLED_BY_DOCTOR", activeUntil: null, guide: { phase: "CLOSED", message: "Lý do: Bác sĩ bận", action: { kind: "REBOOK", label: "Đặt lại lịch", targetId: null }, progress: null, preparation: [] } },
  doi: { ...base, status: "RESCHEDULED", activeUntil: null, guide: { phase: "CLOSED", message: "Đã chuyển sang 14:00 ngày 02/01/2027.", action: { kind: "APPOINTMENT", label: "Xem lịch mới", targetId: "cho" }, progress: null, preparation: [] } },
};

const open = async (page: Page, id: string) => {
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  await page.route(/\/portal\/lich-hen\/\w+$/, (route) => route.fulfill({ json: { success: true, data: { id: route.request().url().split("/").at(-1), ...visits[route.request().url().split("/").at(-1)!] } } }));
  await page.goto(`/tai-khoan/lich-hen/${id}`);
};

for (const width of [390, 1280]) {
  test(`mỗi trạng thái một lời nhắc và một nút chính ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const main = page.getByRole("main");
    const look = async (name: string) => {
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/ct-${name}-${width}.png`, fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    };
    const change = main.getByRole("button", { name: /Đổi lịch|Hủy lịch/ });

    await open(page, "cho");
    await expect(main.getByText("Còn 2 ngày. Đưa mã khám khi đến quầy tiếp nhận.")).toBeVisible();
    await expect(main.getByRole("button", { name: "Mã khám" })).toBeVisible();
    await expect(change).toHaveCount(2);
    await expect(main.getByRole("heading", { name: "Chuẩn bị trước buổi khám" })).toBeVisible();
    await expect(main.getByRole("listitem").filter({ hasText: "Xác nhận" })).toHaveAttribute("aria-current", "step");
    await look("cho");

    await open(page, "den");
    await expect(main.getByText("Đã tiếp nhận lúc 08:05. Chờ bác sĩ gọi vào khám.")).toBeVisible();
    await expect(change).toHaveCount(0);
    await look("den");

    await open(page, "xong");
    await expect(main.getByRole("link", { name: "Mở hóa đơn" })).toHaveAttribute("href", "/tai-khoan/hoa-don/i1");
    await expect(main.getByText("Thẻ BHYT")).toHaveCount(0);
    await look("xong");

    await open(page, "huy");
    await expect(main.getByText("Lý do: Bác sĩ bận")).toBeVisible();
    await expect(main.getByRole("link", { name: "Đặt lại lịch" })).toHaveAttribute("href", "/dat-lich?departmentId=k1&doctorId=d1");
    await expect(main.getByText("Chi phí dự kiến")).toHaveCount(0);
    await expect(change).toHaveCount(0);
    await look("huy");

    await open(page, "doi");
    await main.getByRole("link", { name: "Xem lịch mới" }).click();
    await expect(main.getByText("Còn 2 ngày. Đưa mã khám khi đến quầy tiếp nhận.")).toBeVisible();
  });
}
