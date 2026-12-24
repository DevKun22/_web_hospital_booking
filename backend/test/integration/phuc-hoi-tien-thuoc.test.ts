import {
  assert, authCookie, createDashboardUser, createIssuedPrescription, createMedicineViaApi,
  dashboardHeaders, fixture, http, InvoiceMedicineService, InvoiceService,
  PrescriptionService, prisma, receiveViaApi, test, settleBackgroundWork,
} from "./support/context.js";
import OutboxEventService from "../../src/services/outboxEvent.service.js";

async function createInvoice() {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000801");
  const cookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(cookie, { code: "RECOVER", name: "Thuốc kiểm thử", unitPrice: 2000 });
  await receiveViaApi(cookie, medicine.id, 10);
  const { appointment, prescription } = await createIssuedPrescription({
    code: "RX-RECOVER", phone: "0955700801", timeSlotId: fixture.slotOne.id,
    items: [{ medicineName: "Thuốc kiểm thử", quantity: 4, medicineId: medicine.id }],
  });
  const staffCookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const response = await http.request(`/api/v1/dashboard/invoices/appointments/${appointment.id}`, {
    method: "POST", headers: dashboardHeaders(staffCookie), body: {},
  });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  return { prescription, invoice: response.body.data, appointment };
}

test("yêu cầu đồng bộ được rollback cùng giao dịch nghiệp vụ", async () => {
  await assert.rejects(prisma.$transaction(async (tx) => {
    await OutboxEventService.enqueueMedicineSync({
      target: "APPOINTMENT", targetId: fixture.slotOne.id, dedupeKey: "sync-rollback",
    }, tx);
    throw new Error("rollback");
  }), /rollback/);
  assert.equal(await prisma.outboxEvent.count({ where: { dedupeKey: "sync-rollback" } }), 0);
});

test("cùng sự kiện nghiệp vụ chỉ được xếp một lần và hai worker chỉ giành một lượt", async (t) => {
  const input = { target: "APPOINTMENT" as const, targetId: fixture.slotOne.id, dedupeKey: "sync-dedup" };
  const [first, again] = await Promise.all([
    OutboxEventService.enqueueMedicineSync(input, prisma),
    OutboxEventService.enqueueMedicineSync(input, prisma),
  ]);
  assert.equal(first.id, again.id);
  let calls = 0;
  t.mock.method(InvoiceMedicineService, "syncAppointmentMedicine", async () => { calls += 1; });
  const result = await Promise.all([
    OutboxEventService.dispatchById(first.id),
    OutboxEventService.dispatchById(first.id),
  ]);
  assert.equal(calls, 1);
  assert.equal(result.reduce((sum, item) => sum + item.processed, 0), 1);
  const event = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(event.status, "PROCESSED");
  assert.equal(event.attempts, 1);
});

test("đồng bộ hủy đơn thất bại được worker thử lại và không trừ tiền hai lần", async (t) => {
  const { prescription, invoice } = await createInvoice();
  const sync = t.mock.method(InvoiceMedicineService, "syncMedicineLines", async () => { throw new Error("sync unavailable"); });
  await PrescriptionService.cancel(prescription.id, { userId: fixture.doctorOneUser.id, role: "DOCTOR" });
  await settleBackgroundWork();
  let event = await prisma.outboxEvent.findUniqueOrThrow({
    where: { dedupeKey: `prescription:${prescription.id}:cancelled:medicine-sync` },
  });
  assert.equal(event.status, "PENDING");
  assert.equal(event.attempts, 1);
  assert.match(event.lastError || "", /sync unavailable/);
  assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).totalAmount, invoice.totalAmount);
  sync.mock.restore();
  const retried = await OutboxEventService.dispatchDue(50, new Date(Date.now() + 31_000));
  assert.ok(retried.processed >= 1);
  const updated = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { items: true } });
  assert.equal(updated.totalAmount, invoice.totalAmount - 8000);
  assert.equal(updated.items.filter((item) => item.type === "MEDICINE").length, 0);
  await OutboxEventService.dispatchDue(50, new Date(Date.now() + 120_000));
  assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).totalAmount, updated.totalAmount);
  event = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: event.id } });
  assert.equal(event.status, "PROCESSED");
  assert.equal(event.attempts, 2);
});

test("tiến trình dừng sau commit vẫn để lại yêu cầu để worker khôi phục", async (t) => {
  const { prescription, invoice } = await createInvoice();
  const dispatch = t.mock.method(OutboxEventService, "dispatchById", async () => ({ scanned: 0, processed: 0, retrying: 0, failed: 0 }));
  await PrescriptionService.cancel(prescription.id, { userId: fixture.doctorOneUser.id, role: "DOCTOR" });
  await settleBackgroundWork();
  const event = await prisma.outboxEvent.findUniqueOrThrow({
    where: { dedupeKey: `prescription:${prescription.id}:cancelled:medicine-sync` },
  });
  assert.equal(event.status, "PENDING");
  assert.equal(event.attempts, 0);
  dispatch.mock.restore();
  assert.equal((await OutboxEventService.dispatchDue()).processed, 1);
  assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).totalAmount, invoice.totalAmount - 8000);
});

test("worker lấy lại sự kiện đang xử lý khi lease hết hạn", async (t) => {
  const event = await OutboxEventService.enqueueMedicineSync({
    target: "APPOINTMENT", targetId: fixture.slotOne.id, dedupeKey: "sync-lease",
  }, prisma);
  await prisma.outboxEvent.update({
    where: { id: event.id }, data: { status: "PROCESSING", attempts: 1, lockedAt: new Date(0) },
  });
  t.mock.method(InvoiceMedicineService, "syncAppointmentMedicine", async () => {});
  assert.equal((await OutboxEventService.dispatchById(event.id)).processed, 1);
  const stored = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: event.id } });
  assert.equal(stored.status, "PROCESSED");
  assert.equal(stored.attempts, 2);
});

test("thu tại quầy vẫn thành công khi đồng bộ lỗi và yêu cầu được phục hồi sau đó", async (t) => {
  const { invoice } = await createInvoice();
  const sync = t.mock.method(InvoiceMedicineService, "syncAppointmentMedicine", async () => { throw new Error("sync unavailable"); });
  const paid = await InvoiceService.pay(invoice.id, { paymentMethod: "CASH" }, fixture.adminUser.id);
  await settleBackgroundWork();
  assert.equal(paid.status, "PAID");
  const event = await prisma.outboxEvent.findUniqueOrThrow({ where: { dedupeKey: `invoice:${invoice.id}:paid:medicine-sync` } });
  assert.equal(event.status, "PENDING");
  sync.mock.restore();
  assert.equal((await OutboxEventService.dispatchById(event.id, new Date(Date.now() + 31_000))).processed, 1);
  const stored = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
  assert.equal(stored.status, "PAID");
  assert.equal(stored.finalAmount, paid.finalAmount);
});
