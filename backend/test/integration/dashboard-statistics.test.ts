import DataExportService from "../../src/services/dataExport.service.js";
import { assert, authCookie, createStoredAppointment, dashboardCall, fixture, prisma, test } from "./support/context.js";

// Trang Tổng quan: tiền theo ngày nhận và ngày hoàn (giờ Việt Nam), lịch theo ngày khám, tỷ lệ chỉ tính lịch đã có kết quả.
let nextPhone = 911300000;
const visit = async (code: string, day: string, status: "COMPLETED" | "NO_SHOW" | "CANCELLED_BY_ADMIN" | "RESCHEDULED" | "CONFIRMED", patientId?: string) => {
  const created = await createStoredAppointment({ status: "COMPLETED", bookingCode: code, phone: `0${(nextPhone += 1)}` });
  return prisma.appointment.update({
    where: { id: created.id },
    data: { status, timeSlotId: null, appointmentDate: new Date(`${day}T00:00:00.000Z`), ...(patientId ? { patientId } : {}) },
  });
};
const at = (value: string) => new Date(`${value}+07:00`);

test("tổng quan: tiền theo ngày nhận, trừ đủ khoản hoàn, so với cùng kỳ tháng trước và khớp tệp CSV", async () => {
  const cookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const first = await visit("TQ-1", "2026-03-02", "COMPLETED");
  const second = await visit("TQ-2", "2026-03-03", "COMPLETED");
  const third = await visit("TQ-3", "2026-03-03", "COMPLETED", first.patientId);
  await visit("TQ-VANG", "2026-03-03", "NO_SHOW");
  await visit("TQ-HUY", "2026-03-03", "CANCELLED_BY_ADMIN");
  await visit("TQ-DOI", "2026-03-03", "RESCHEDULED");
  await visit("TQ-CHO", "2026-03-04", "CONFIRMED");
  const earlier = await visit("TQ-TRUOC", "2026-02-02", "COMPLETED", second.patientId);
  await visit("TQ-NGOAI", "2026-02-20", "COMPLETED");

  const invoice = (code: string, appointment: { id: string; patientId: string }, finalAmount: number, extra: object) =>
    prisma.invoice.create({
      data: { invoiceCode: code, barcode: `MV-${code}`, appointmentId: appointment.id, patientId: appointment.patientId, totalAmount: finalAmount, finalAmount, ...extra },
    });
  // Lập hóa đơn tháng trước nhưng trả tiền 00:30 ngày 02/03 giờ Việt Nam (vẫn là 01/03 theo UTC).
  const paid = await invoice("TQ-HD1", first, 300000, { status: "PAID", paymentMethod: "VNPAY", createdAt: at("2026-02-10T09:00:00"), paidAt: at("2026-03-02T00:30:00"), refundedAmount: 40000 });
  await prisma.invoiceItem.create({ data: { invoiceId: paid.id, type: "MEDICINE", description: "Thuốc không cấp", quantity: 1, unitPrice: 40000, amount: 40000, refundedAt: at("2026-03-03T10:00:00") } });
  await prisma.invoiceSupplement.create({ data: { supplementCode: "TQ-BS1", invoiceId: paid.id, amount: 20000, status: "PAID", paymentMethod: "CASH", paidAt: at("2026-03-03T11:00:00") } });
  await prisma.invoiceSupplement.create({ data: { supplementCode: "TQ-BS2", invoiceId: paid.id, amount: 15000, status: "UNPAID" } });
  await invoice("TQ-HD2", second, 200000, { status: "REFUNDED", paymentMethod: "CASH", paidAt: at("2026-03-03T08:00:00"), refundedAt: at("2026-03-03T17:00:00"), refundedAmount: 200000 });
  await invoice("TQ-HD3", third, 90000, { status: "UNPAID" });
  await invoice("TQ-HD0", earlier, 100000, { status: "PAID", paymentMethod: "CASH", paidAt: at("2026-02-03T08:00:00") });
  // Khoản trả thừa không phải doanh thu, chỉ nằm ở tiền chờ hoàn.
  await prisma.paymentTransaction.create({
    data: { invoiceId: paid.id, provider: "VNPAY", status: "SUCCESS", amount: 300000, transactionCode: "TQ-THUA", surplusReason: "DUPLICATE", paidAt: at("2026-03-02T01:00:00"), expiredAt: at("2026-03-02T01:05:00") },
  });

  const reply = await dashboardCall("GET", "/api/v1/dashboard/statistics/overview?from=2026-03-01&to=2026-03-04", cookie);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  const data = reply.body.data;
  assert.deepEqual(data.previousRange, { from: "2026-02-01", to: "2026-02-04" });
  const { slotsBooked, slotsOpen, ...current } = data.current;
  assert.equal(slotsBooked + slotsOpen, 0);
  assert.deepEqual(current, { collected: 520000, refunded: 240000, completed: 3, cancelled: 1, noShow: 1, people: 2, newPeople: 1 });
  assert.deepEqual(data.previous, { collected: 100000, refunded: 0, completed: 1, cancelled: 0, noShow: 0 });
  assert.deepEqual(data.daily, [
    { date: "2026-03-01", completed: 0, cancelled: 0, noShow: 0, collected: 0 },
    { date: "2026-03-02", completed: 1, cancelled: 0, noShow: 0, collected: 300000 },
    { date: "2026-03-03", completed: 2, cancelled: 1, noShow: 1, collected: 220000 },
    { date: "2026-03-04", completed: 0, cancelled: 0, noShow: 0, collected: 0 },
  ]);
  assert.deepEqual(data.payments, [{ method: "VNPAY", amount: 300000 }, { method: "CASH", amount: 220000 }]);
  assert.deepEqual(data.departments.map((item: { completed: number; missed: number }) => [item.completed, item.missed]), [[3, 2]]);
  assert.equal(data.waiting.unpaidAmount, 105000);
  assert.equal(data.waiting.refundAmount, 300000);

  const { csv } = await DataExportService.revenue({ fromText: "2026-03-01", toText: "2026-03-04" });
  assert.match(csv, /Tổng,520000,240000,280000/);
});

test("tổng quan: ngày sai hoặc kỳ quá dài bị từ chối, người không có quyền không xem được", async () => {
  const admin = await authCookie(fixture.adminUser.id, "ADMIN");
  const status = async (query: string, cookie = admin) => (await dashboardCall("GET", `/api/v1/dashboard/statistics/overview?${query}`, cookie)).status;
  assert.equal(await status("from=01-03-2026&to=2026-03-04"), 400);
  assert.equal(await status("from=2026-03-05&to=2026-03-04"), 400);
  assert.equal(await status("from=2024-01-01&to=2026-03-04"), 400);
  assert.equal(await status("", await authCookie(fixture.doctorOneUser.id, "DOCTOR")), 403);
});
