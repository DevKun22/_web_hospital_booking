import { expect, test, type Page } from "@playwright/test";

// Máy quét ở quầy gõ mã khám rồi Enter: mỗi quầy mở thẳng đúng việc của lần khám đó.
test.describe.configure({ timeout: 150_000 });

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const day = (offset: number) => new Date(Date.now() + 7 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const doctor = { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử" } };
const department = { id: "dep", name: "Khoa tổng quát" };

const appointment = (id: string, code: string, patientName: string, date: string) => ({
  id, bookingCode: code, patientName, patientPhone: "0900000000", patientEmail: null, status: "CONFIRMED", appointmentDate: `${date}T00:00:00.000Z`,
  startTime: "08:00", endTime: "08:30", hasBHYT: false, doctor, department, package: null, invoice: null, createdAt: "2026-12-24T07:00:00.000Z", updatedAt: "2026-12-24T07:00:00.000Z",
});
const appointments = [appointment("a1", "BK20261228111111", "Người Hôm Nay", day(0)), appointment("a2", "BK20261228222222", "Người Hôm Sau", day(1))];
const invoice = {
  id: "i1", invoiceCode: "INV-THU", barcode: "BC1", status: "UNPAID", paymentMethod: null, paidAt: null, paymentReference: null,
  totalAmount: 285000, bhytDiscount: 0, finalAmount: 285000, amountDue: 285000, refundPendingAmount: 0, createdAt: "2026-12-24T07:00:00.000Z", updatedAt: "2026-12-24T07:00:00.000Z",
  patient: { id: "p1", fullName: "Người Hôm Nay", phone: "0900000000", email: null }, appointment: { ...appointments[0], status: "COMPLETED" },
  items: [{ id: "l1", description: "Phí khám", quantity: 1, unitPrice: 285000, amount: 285000 }], supplements: [], paymentTransactions: [],
};
const prescription = {
  id: "r1", prescriptionCode: "PR-1", note: null, issuedAt: "2026-12-24T12:00:00.000Z", readyAt: "2026-12-24T13:35:00.000Z", group: "WAITING_PAYMENT", dispensedAt: null, dispenseNote: null,
  patient: { fullName: "Người Hôm Nay", phone: "0900000000" }, doctor, dispensedBy: null, stockIssueCount: 0,
  appointment: { bookingCode: "BK20261228111111", patientName: "Người Hôm Nay", appointmentDate: `${day(0)}T00:00:00.000Z`, startTime: "08:00", allergies: null, invoice: { invoiceCode: "INV-THU", status: "UNPAID" } },
  items: [{ id: "r1-1", medicineName: "Thuốc mẫu", dosage: "1 viên", frequency: "2 lần/ngày", duration: "5 ngày", quantity: 10, unit: "viên", instruction: null, medicineId: "m1", dispensedQuantity: 0, fulfillmentStatus: "PENDING", fulfillmentNote: null, medicine: { id: "m1", code: "M", name: "Thuốc mẫu", unit: "viên" }, stock: { issue: null, available: 50, lots: [], unbatched: 10 } }],
};

async function mock(page: Page) {
  const writes: string[] = [];
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    const q = url.searchParams.get("q") ?? "";
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    const list = (items: unknown[], more = {}) => reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 }, ...more });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") {
      return reply({ id: "u1", fullName: "Nhân viên thử", role: "ADMIN", phone: null, email: null, avatar: null, permissions: ["appointment.view", "appointment.front_desk", "invoice.view", "invoice.collect", "pharmacy.view", "pharmacy.dispense"] });
    }
    if (req.method() !== "GET") writes.push(path);
    if (path === "/dashboard/appointments") return list(appointments.filter((item) => item.bookingCode.includes(q)));
    const one = path.match(/\/dashboard\/appointments\/(a\d)$/);
    if (one) return reply(appointments.find((item) => item.id === one[1]));
    if (path === "/dashboard/invoices/i1") return reply(invoice);
    if (path === "/dashboard/invoices") return list(invoice.appointment.bookingCode.includes(q) ? [invoice] : []);
    if (path === "/dashboard/pharmacy/prescriptions/r1") return reply(prescription);
    if (path === "/dashboard/pharmacy/prescriptions") {
      const found = prescription.appointment.bookingCode.includes(q);
      return list(found && url.searchParams.get("group") === "WAITING_PAYMENT" ? [prescription] : [], { counts: { READY: 0, WAITING_PAYMENT: found ? 1 : 0, STALE: 0, DISPENSED: 0 } });
    }
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    return list([]);
  });
  return writes;
}

const shot = async (page: Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
};
const scan = async (page: Page, box: string, code: string) => {
  await page.getByRole("textbox", { name: box }).click();
  await page.keyboard.type(code);
  await page.keyboard.press("Enter");
};

test("quét một mã, ba quầy mở đúng việc và không tự ghi gì", async ({ page }) => {
  const writes = await mock(page);

  await page.goto("/dashboard/appointments");
  await scan(page, "Tìm lịch hẹn", "BK20261228111111");
  const today = page.getByRole("dialog", { name: /Người Hôm Nay/ });
  await expect(today.getByRole("button", { name: "Tiếp nhận", exact: true })).toBeVisible();
  await expect(today.getByText("Hỏi lại họ tên và số điện thoại trước khi tiếp nhận.")).toBeVisible();
  await shot(page, "qr-tiep-nhan");
  await page.keyboard.press("Escape");
  // Mở xong thì ô tìm trống, quét người kế tiếp không bị nối mã.
  await expect(page.getByRole("textbox", { name: "Tìm lịch hẹn" })).toHaveValue("");

  await scan(page, "Tìm lịch hẹn", "BK20261228222222");
  const later = page.getByRole("dialog", { name: /Người Hôm Sau/ });
  await expect(later.getByText(/không phải hôm nay/)).toBeVisible();
  await expect(later.getByRole("button", { name: "Tiếp nhận", exact: true })).toHaveCount(0);
  await shot(page, "qr-khac-ngay");
  await page.keyboard.press("Escape");

  await scan(page, "Tìm lịch hẹn", "BK20261228999999");
  await expect(page.getByText(/Không tìm thấy mã khám này/).first()).toBeVisible();

  await page.goto("/dashboard/invoices");
  await scan(page, "Tìm hóa đơn", "bk20261228111111");
  await expect(page.getByRole("button", { name: "Ghi nhận thu tại quầy" })).toBeVisible();
  await shot(page, "qr-thu-ngan");

  // Không bấm vào ô nào trước: chữ máy quét gõ vẫn tự vào ô tìm.
  await page.goto("/dashboard/pharmacy");
  await expect(page.getByRole("tab", { name: /Chờ thu tiền/ })).toBeVisible();
  await page.keyboard.type("BK20261228111111");
  await page.keyboard.press("Enter");
  const order = page.getByRole("dialog", { name: /Người Hôm Nay/ });
  await expect(order.getByText("Chưa thanh toán, chưa cấp được.")).toBeVisible();
  await expect(order.getByRole("button", { name: "Cấp thuốc", exact: true })).toBeDisabled();
  await shot(page, "qr-quay-thuoc");

  expect(writes).toEqual([]);
});
