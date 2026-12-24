import {
  assert, authCookie, createDashboardUser, createIssuedPrescription, createMedicineViaApi, dashboardHeaders, fixture, http,
  InvoiceMedicineService, InvoiceService, prisma, receiveViaApi, test, settleBackgroundWork,
} from "./support/context.js";
import PharmacyQueueService from "../../src/services/pharmacyQueue.service.js";

type Item = { id: string; prescriptionCode: string; group: string; stockIssueCount: number; appointment: { allergies: string | null; patientName: string }; items: { stock: { issue: string | null; lots: { batchNumber: string; quantity: number }[]; unbatched: number } | null }[] };
type Queue = { items: Item[]; counts: Record<string, number>; pagination: { total: number } };

test("hàng đợi quầy thuốc chia nhóm theo tiền, mới trả lên đầu, báo dược sĩ đúng lúc cấp được", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000801");
  const cookie = await authCookie(pharmacist.id, "PHARMACIST");
  const adminCookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const priced = await createMedicineViaApi(cookie, { code: "Q-PRICED", name: "Thuốc có giá", unitPrice: 2000 });
  const free = await createMedicineViaApi(cookie, { code: "Q-FREE", name: "Thuốc miễn phí", unitPrice: 0 });
  await receiveViaApi(cookie, priced.id, 30);
  await receiveViaApi(cookie, free.id, 2);

  const issue = async (code: string, medicineId: string, quantity = 4) => {
    const { appointment, prescription } = await createIssuedPrescription({
      code, phone: `09557${String(code.length * 1000 + Math.floor(Math.random() * 900)).padStart(5, "0")}`, timeSlotId: fixture.slotOne.id,
      items: [{ medicineName: "Thuốc", quantity, medicineId }],
    });
    // Trả chỗ để tạo tiếp nhiều đơn trong cùng một test.
    await prisma.appointment.update({ where: { id: appointment.id }, data: { timeSlotId: null } });
    return { appointment, prescription };
  };
  const bill = async (appointmentId: string) => {
    const created = await http.request(`/api/v1/dashboard/invoices/appointments/${appointmentId}`, { method: "POST", headers: dashboardHeaders(adminCookie), body: {} });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    return created.body.data.id as string;
  };
  const queue = async (query = "") => {
    const response = await http.request(`/api/v1/dashboard/pharmacy/prescriptions${query}`, { headers: dashboardHeaders(cookie) });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return response.body.data as Queue;
  };
  const codes = (data: Queue) => data.items.map((item) => item.prescriptionCode);
  const notices = (prescriptionId: string) => prisma.notification.count({ where: { userId: pharmacist.id, entityId: prescriptionId, title: "Có đơn thuốc cấp được ngay" } });

  const freeOrder = await issue("RX-Q-FREE", free.id);
  const noInvoice = await issue("RX-Q-NOINVOICE", priced.id);
  const unpaid = await issue("RX-Q-UNPAID", priced.id);
  const refunded = await issue("RX-Q-REFUNDED", priced.id);
  const old = await issue("RX-Q-OLDER", priced.id);
  const unpaidInvoice = await bill(unpaid.appointment.id);
  const refundedInvoice = await bill(refunded.appointment.id);
  const oldInvoice = await bill(old.appointment.id);
  await InvoiceService.pay(refundedInvoice, { paymentMethod: "CASH" });
  await settleBackgroundWork();
  await prisma.invoice.update({ where: { id: refundedInvoice }, data: { status: "REFUNDED" } });
  await InvoiceService.pay(oldInvoice, { paymentMethod: "CASH" });
  await settleBackgroundWork();
  const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000);
  await prisma.invoice.update({ where: { id: oldInvoice }, data: { paidAt: tenDaysAgo } });
  await prisma.prescription.update({ where: { id: old.prescription.id }, data: { issuedAt: tenDaysAgo } });

  const before = await queue();
  assert.deepEqual(codes(before), ["RX-Q-FREE"]);
  assert.deepEqual(before.counts, { READY: 1, WAITING_PAYMENT: 2, STALE: 1, DISPENSED: 0 });
  assert.equal(before.items[0]!.items[0]!.stock?.issue, "SHORT");
  assert.equal(before.items[0]!.stockIssueCount, 1);
  assert.deepEqual(codes(await queue("?group=WAITING_PAYMENT")), ["RX-Q-UNPAID", "RX-Q-NOINVOICE"]);
  assert.deepEqual(codes(await queue("?group=STALE")), ["RX-Q-OLDER"]);
  assert.equal(await notices(unpaid.prescription.id), 0);

  // Trả tiền xong: lên đầu nhóm cấp được và dược sĩ được báo đúng một lần.
  await InvoiceService.pay(unpaidInvoice, { paymentMethod: "CASH" });
  await settleBackgroundWork();
  assert.deepEqual(codes(await queue()), ["RX-Q-UNPAID", "RX-Q-FREE"]);
  assert.equal(await notices(unpaid.prescription.id), 1);
  await PharmacyQueueService.notifyReady({ appointmentId: unpaid.appointment.id });
  assert.equal(await notices(unpaid.prescription.id), 1);

  // Tìm ở nhóm này vẫn biết đơn đang nằm ở nhóm khác; ký tự đặc biệt không thành mẫu tìm.
  const searched = await queue("?q=NOINVOICE");
  assert.deepEqual([searched.items.length, searched.counts.WAITING_PAYMENT, searched.counts.READY], [0, 1, 0]);
  assert.equal((await queue("?q=%25")).counts.READY, 0);

  // Nhóm phải khớp chốt chặn lúc cấp thuốc.
  for (const { prescription } of [freeOrder, noInvoice, unpaid, old]) {
    const detail = await http.request(`/api/v1/dashboard/pharmacy/prescriptions/${prescription.id}`, { headers: dashboardHeaders(cookie) });
    const { covered } = await InvoiceMedicineService.medicineCoverage(prescription.id);
    assert.equal(detail.body.data.group !== "WAITING_PAYMENT", covered, detail.body.data.prescriptionCode);
  }
});

test("lô hiện trước khi cấp đúng là lô bị trừ, dị ứng khai Không thì không cảnh báo", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000802");
  const cookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(cookie, { code: "Q-LOT", name: "Thuốc theo lô", unitPrice: 0 });
  const receive = (batchNumber: string, days: number, quantity: number) =>
    http.request(`/api/v1/dashboard/pharmacy/medicines/${medicine.id}/receipts`, {
      method: "POST", headers: dashboardHeaders(cookie),
      body: { quantity, batchNumber, expiryDate: new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10) },
    });
  assert.equal((await receive("LATE", 400, 10)).status, 201);
  assert.equal((await receive("SOON", 30, 3)).status, 201);
  const { appointment, prescription } = await createIssuedPrescription({
    code: "RX-LOT", phone: "0955700802", timeSlotId: fixture.slotOne.id,
    items: [{ medicineName: "Thuốc theo lô", quantity: 5, medicineId: medicine.id }],
  });
  const setAllergies = (allergies: string) => prisma.appointmentPatientInfo.upsert({ where: { appointmentId: appointment.id }, create: { appointmentId: appointment.id, allergies }, update: { allergies } });
  const detail = async () => (await http.request(`/api/v1/dashboard/pharmacy/prescriptions/${prescription.id}`, { headers: dashboardHeaders(cookie) })).body.data as Item;

  await setAllergies("Không");
  const shown = await detail();
  assert.equal(shown.appointment.allergies, null);
  assert.deepEqual(shown.items[0]!.stock!.lots.map((lot) => [lot.batchNumber, lot.quantity]), [["SOON", 3], ["LATE", 2]]);
  await setAllergies("Penicillin");
  assert.equal((await detail()).appointment.allergies, "Penicillin");

  const done = await http.request(`/api/v1/dashboard/pharmacy/prescriptions/${prescription.id}/dispense`, { method: "POST", headers: dashboardHeaders(cookie), body: { confirmed: true } });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  const taken = await prisma.stockMovement.findMany({ where: { type: "DISPENSE", medicineId: medicine.id }, include: { batch: true } });
  assert.deepEqual(new Map(taken.map((row) => [row.batch?.batchNumber, -row.quantity])), new Map([["SOON", 3], ["LATE", 2]]));

  const expiring = await http.request("/api/v1/dashboard/pharmacy/medicines?expiring=true", { headers: dashboardHeaders(cookie) });
  assert.equal(expiring.body.data.summary.expiring, 0);
  assert.equal((await receive("SOON2", 20, 1)).status, 201);
  const after = await http.request("/api/v1/dashboard/pharmacy/medicines?expiring=true", { headers: dashboardHeaders(cookie) });
  assert.deepEqual([after.body.data.summary.expiring, after.body.data.items[0].code], [1, "Q-LOT"]);
});
