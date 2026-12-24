import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

const envelope = (data: unknown) => ({ success: true, data });
const page1 = (data: unknown[]) => ({ ...envelope(data), meta: { totalPages: 1, page: 1, total: data.length, limit: 50, hasNextPage: false } });
const doctor = { title: "BS.", user: { fullName: "Bác Sĩ Thử", avatar: null }, department: { name: "Khoa tổng quát" } };
const visit = { id: "v1", bookingCode: "BK-V1", patientName: "Người Khám Thử", dependentProfileId: null, appointmentDate: "2026-12-23T00:00:00.000Z", startTime: "14:30", endTime: "15:00" };
const related = {
  appointmentId: "v1", invoiceId: "i1", invoiceStatus: "PAID", recordId: "r1",
  todos: [
    { kind: "PICKUP", title: "Nhận thuốc đã trả tiền", detail: "Thuốc thử A · 4 gói", hint: "Đến quầy thuốc, đọc mã đơn PR-CHO", target: { kind: "prescription", id: "cho" } },
    { kind: "REFUND", title: "Nhận lại 99.000 đ", detail: "Tiền thuốc không được cấp", hint: "Đến quầy thu ngân, đọc mã hóa đơn INV-THU", target: { kind: "invoice", id: "i1" } },
  ],
  links: [
    { kind: "appointment", id: "v1", label: "Lịch khám", note: "23/12/2026 · 14:30" },
    { kind: "record", id: "r1", label: "Kết quả khám", note: "Đã có" },
    { kind: "prescriptions", id: null, label: "Đơn thuốc (2)", note: "1 chờ nhận · 1 đã hủy" },
    { kind: "invoice", id: "i1", label: "Hóa đơn 651.000 đ", note: "Đã thanh toán · chờ hoàn 99.000 đ" },
  ],
};
const prescription = (id: string, appointment: typeof visit, cancelled = false) => ({
  id, prescriptionCode: `PR-${id.toUpperCase()}`, createdAt: "2026-12-23T07:00:00.000Z", issuedAt: "2026-12-23T07:00:00.000Z",
  cancelledAt: cancelled ? "2026-12-23T08:00:00.000Z" : null, status: cancelled ? "CANCELLED" : "ISSUED",
  state: cancelled ? "CANCELLED" : "WAITING", stateLabel: cancelled ? "Bác sĩ đã hủy, không dùng" : "Chờ nhận tại quầy thuốc",
  stateTone: cancelled ? "CANCELLED" : "TODO", stateNote: cancelled ? "Chờ hoàn 99.000 đ" : "Đã trả 172.000 đ",
  billing: { collected: 99000, refundPending: cancelled ? 99000 : 0, refunded: 0 }, appointment, doctor, related,
  items: [{ id: `m-${id}`, medicineName: `Thuốc thử ${id}`, dosage: "1 gói", frequency: "2 lần/ngày", duration: "2 ngày", quantity: 4, unit: "gói" }],
});
const prescriptions = [prescription("cho", visit), prescription("huy", visit, true), prescription("cu", { ...visit, id: "v0", appointmentDate: "2026-12-21T00:00:00.000Z" })];

const open = async (page: Page, path: string) => {
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  const answer = (url: RegExp, json: unknown) => page.route(url, (route) => route.fulfill({ json }));
  await answer(/\/portal\/ket-qua\?/, page1([]));
  await answer(/\/portal\/don-thuoc\?/, page1(prescriptions));
  for (const item of prescriptions) await answer(new RegExp(`/portal/don-thuoc/${item.id}$`), envelope(item));
  await answer(/\/portal\/lich-hen\/v1$/, envelope({ ...visit, status: "COMPLETED", estimatedPrice: 300000, finalAmount: 651000, hasBHYT: false, doctor, department: { name: "Khoa tổng quát", slug: null }, related }));
  await answer(/\/portal\/hoa-don\/i1$/, envelope({
    id: "i1", invoiceCode: "INV-THU", status: "PAID", paymentMethod: "VNPAY", paidAt: "2026-12-23T07:30:00.000Z", createdAt: "2026-12-23T07:00:00.000Z",
    totalAmount: 651000, finalAmount: 651000, bhytDiscount: 0, refundPending: 99000, refunded: 0, supplements: [], related,
    appointment: { ...visit, department: { name: "Khoa tổng quát" } },
    items: [{ id: "l1", description: "Thuốc thử huy", quantity: 1, unitPrice: 99000, amount: 99000 }],
    refundLines: [{ id: "l1", description: "Thuốc thử huy", amount: 99000, reason: "CANCELLED", refundedAt: null }],
  }));
  await page.goto(path);
};

for (const width of [390, 1280]) {
  test(`các hồ sơ của một lần khám nối với nhau và nói cùng một tình trạng ở ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });
    const main = page.getByRole("main");

    await open(page, "/tai-khoan/lich-hen/v1");
    await expect(page.getByRole("heading", { name: "Bạn còn 2 việc" })).toBeVisible();
    await expect(page.getByText("Chi phí dự kiến")).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Tiến trình lịch hẹn" })).toHaveCount(0);
    await shot("lich");

    // Nhiều đơn thì mở danh sách chỉ của lần khám này, rồi xem được tất cả.
    await page.getByRole("link", { name: /Đơn thuốc \(2\)/ }).click();
    const visits = page.getByRole("region", { name: /^Đơn thuốc lịch khám/ });
    await expect(visits).toHaveCount(1);
    await expect(visits.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("link", { name: "Xem tất cả đơn thuốc" }).click();
    await expect(visits).toHaveCount(2);
    await expect(visits.first().getByText("Mỗi lần 1 gói, 2 lần/ngày, 2 ngày")).toHaveCount(1);
    await shot("don");

    await visits.first().getByRole("link", { name: /Bác sĩ đã hủy, không dùng/ }).click();
    await expect(page.getByText(/Không dùng thuốc trong đơn này/)).toBeVisible();
    await expect(page.getByText("Mỗi lần")).toHaveCount(0);
    await shot("don-huy");
    await page.getByRole("link", { name: "Mở hóa đơn" }).click();
    await expect(page.getByRole("region", { name: "Tiền chờ hoàn" })).toContainText("INV-THU");
    await expect(main.getByText("Chờ hoàn · bác sĩ hủy đơn thuốc")).toBeVisible();
    await expect(main.getByText("552.000 đ")).toBeVisible();
    await shot("hoa-don");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
