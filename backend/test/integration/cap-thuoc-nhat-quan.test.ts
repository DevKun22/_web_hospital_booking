import {
  assert, authCookie, createDashboardUser, createIssuedPrescription,
  createMedicineViaApi, dashboardHeaders, fixture, http, InvoiceMedicineService,
  PrescriptionService, prisma, receiveViaApi, test, isoDateFromToday, settleBackgroundWork,
} from "./support/context.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

async function setup(code: string, unitPrice = 0) {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000701");
  const cookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(cookie, { code, name: "Thuốc kiểm thử", unitPrice });
  await receiveViaApi(cookie, medicine.id, 10);
  const { appointment, prescription } = await createIssuedPrescription({
    code: `RX-${code}`, phone: "0955700701", timeSlotId: fixture.slotOne.id,
    items: [{ medicineName: "Thuốc kiểm thử", quantity: 4, medicineId: medicine.id }],
  });
  const dispense = () => http.request(`/api/v1/dashboard/pharmacy/prescriptions/${prescription.id}/dispense`, {
    method: "POST", headers: dashboardHeaders(cookie), body: { confirmed: true },
  });
  return { medicine, prescription, appointment, dispense, cookie };
}

test("hủy đơn với trạng thái cũ không thể hủy đơn vừa được cấp", async (t) => {
  const { medicine, prescription, dispense } = await setup("ATOMIC-CANCEL");
  const original = prisma.prescription.findUnique.bind(prisma.prescription);
  const read = deferred();
  const resume = deferred();
  let intercepted = false;
  const delegate = prisma.prescription;
  const previous = delegate.findUnique;
  t.after(() => { delegate.findUnique = previous; });
  delegate.findUnique = (async (args: Parameters<typeof original>[0]) => {
    const result = await original(args);
    if (!intercepted && args.where.id === prescription.id && args.select?.dispenseStatus) {
      intercepted = true;
      read.resolve();
      await resume.promise;
    }
    return result;
  }) as unknown as typeof delegate.findUnique;
  const cancellation = assert.rejects(
    PrescriptionService.cancel(prescription.id, { userId: fixture.doctorOneUser.id, role: "DOCTOR" }),
    (error: { statusCode?: number }) => error.statusCode === 409,
  );
  await read.promise;
  try {
    const response = await dispense();
    assert.equal(response.status, 200, JSON.stringify(response.body));
  } finally {
    resume.resolve();
  }
  await cancellation;
  const stored = await prisma.prescription.findUniqueOrThrow({ where: { id: prescription.id } });
  assert.equal(stored.status, "ISSUED");
  assert.equal(stored.dispenseStatus, "DISPENSED");
  assert.equal((await prisma.medicine.findUniqueOrThrow({ where: { id: medicine.id } })).stockQuantity, 6);
  assert.equal(await prisma.stockMovement.count({ where: { type: "DISPENSE" } }), 1);
});

test("đồng bộ đang chờ phải đọc lại đơn đã hủy để không thêm lại tiền thuốc", async (t) => {
  const { prescription, appointment } = await setup("ATOMIC-SYNC", 2000);
  const cookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const created = await http.request(`/api/v1/dashboard/invoices/appointments/${appointment.id}`, {
    method: "POST", headers: dashboardHeaders(cookie), body: {},
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const original = prisma.invoice.findUnique.bind(prisma.invoice);
  const read = deferred();
  const resume = deferred();
  let intercepted = false;
  const delegate = prisma.invoice;
  const previous = delegate.findUnique;
  t.after(() => { delegate.findUnique = previous; });
  delegate.findUnique = (async (args: Parameters<typeof original>[0]) => {
    const result = await original(args);
    if (!intercepted && args.where.appointmentId === appointment.id) {
      intercepted = true;
      read.resolve();
      await resume.promise;
    }
    return result;
  }) as unknown as typeof delegate.findUnique;
  const syncing = InvoiceMedicineService.syncMedicineLines(prescription.id);
  await read.promise;
  try {
    await PrescriptionService.cancel(prescription.id, { userId: fixture.doctorOneUser.id, role: "DOCTOR" });
    await settleBackgroundWork();
  } finally {
    resume.resolve();
  }
  await syncing;
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: created.body.data.id }, include: { items: true } });
  assert.equal(invoice.items.filter((line) => line.type === "MEDICINE").length, 0);
  assert.equal(invoice.totalAmount, created.body.data.totalAmount - 8000);
  assert.equal(invoice.finalAmount, created.body.data.finalAmount - 8000);
});

test("dòng tiền thuốc đã hoàn không còn cho phép cấp thuốc", async () => {
  const { medicine, prescription, appointment, dispense } = await setup("ATOMIC-REFUND", 2000);
  const cookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const created = await http.request(`/api/v1/dashboard/invoices/appointments/${appointment.id}`, {
    method: "POST", headers: dashboardHeaders(cookie), body: {},
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  await prisma.invoice.update({ where: { id: created.body.data.id }, data: { status: "PAID", paidAt: new Date() } });
  await prisma.invoiceItem.updateMany({
    where: { invoiceId: created.body.data.id, prescriptionItemId: prescription.items[0].id },
    data: { refundedAt: new Date() },
  });
  const response = await dispense();
  assert.equal(response.status, 409, JSON.stringify(response.body));
  assert.equal(response.body.code, "PAYMENT_REQUIRED");
  assert.equal((await prisma.prescription.findUniqueOrThrow({ where: { id: prescription.id } })).dispenseStatus, "NOT_DISPENSED");
  assert.equal((await prisma.medicine.findUniqueOrThrow({ where: { id: medicine.id } })).stockQuantity, 10);
  assert.equal(await prisma.stockMovement.count({ where: { type: "DISPENSE" } }), 0);
});

test("xử lý dòng thuốc với trạng thái cũ bị từ chối sau khi đơn bị hủy", async (t) => {
  const { prescription } = await setup("ATOMIC-RESOLVE");
  const original = prisma.prescriptionItem.findFirst.bind(prisma.prescriptionItem);
  const read = deferred();
  const resume = deferred();
  const delegate = prisma.prescriptionItem;
  const previous = delegate.findFirst;
  t.after(() => { delegate.findFirst = previous; });
  delegate.findFirst = (async (args: Parameters<typeof original>[0]) => {
    const result = await original(args);
    read.resolve();
    await resume.promise;
    return result;
  }) as unknown as typeof delegate.findFirst;
  const actor = { userId: fixture.doctorOneUser.id, role: "DOCTOR" as const };
  const resolving = assert.rejects(
    PrescriptionService.resolveItem(prescription.id, prescription.items[0].id, { status: "OUTSIDE" }, actor),
    (error: { statusCode?: number }) => error.statusCode === 409,
  );
  await read.promise;
  try {
    await PrescriptionService.cancel(prescription.id, actor);
    await settleBackgroundWork();
  } finally {
    resume.resolve();
  }
  await resolving;
  const item = await prisma.prescriptionItem.findUniqueOrThrow({ where: { id: prescription.items[0].id } });
  assert.equal(item.fulfillmentStatus, "PENDING");
  assert.equal(item.dispensedQuantity, 0);
});

test("hai đơn dùng chung thuốc theo lô được cấp nối tiếp và sổ kho khớp tồn", async () => {
  const { medicine, prescription, dispense, cookie } = await setup("ATOMIC-FEFO");
  const receipt = await http.request(`/api/v1/dashboard/pharmacy/medicines/${medicine.id}/receipts`, {
    method: "POST", headers: dashboardHeaders(cookie),
    body: { quantity: 6, batchNumber: "NEAR", expiryDate: isoDateFromToday(100) },
  });
  assert.equal(receipt.status, 201, JSON.stringify(receipt.body));
  const { prescription: second } = await createIssuedPrescription({
    code: "RX-ATOMIC-FEFO-2", phone: "0955700702", timeSlotId: fixture.slotTwo.id,
    items: [{ medicineName: "Thuốc kiểm thử", quantity: 4, medicineId: medicine.id }],
  });
  const responses = await Promise.all([
    dispense(),
    http.request(`/api/v1/dashboard/pharmacy/prescriptions/${second.id}/dispense`, {
      method: "POST", headers: dashboardHeaders(cookie), body: { confirmed: true },
    }),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [200, 200], JSON.stringify(responses));
  assert.equal((await prisma.medicine.findUniqueOrThrow({ where: { id: medicine.id } })).stockQuantity, 8);
  assert.equal((await prisma.stockBatch.findFirstOrThrow({ where: { medicineId: medicine.id } })).quantity, 0);
  const movements = await prisma.stockMovement.findMany({ where: { medicineId: medicine.id, type: "DISPENSE" } });
  assert.equal(movements.reduce((sum, movement) => sum + movement.quantity, 0), -8);
  assert.equal(movements.filter((movement) => movement.batchId !== null).reduce((sum, movement) => sum + movement.quantity, 0), -6);
  const items = await prisma.prescriptionItem.findMany({ where: { prescriptionId: { in: [prescription.id, second.id] } } });
  assert.deepEqual(items.map((item) => item.dispensedQuantity), [4, 4]);
});

test("phát hành với bản nháp cũ không thể khôi phục đơn vừa bị hủy", async (t) => {
  const { prescription } = await setup("ATOMIC-ISSUE");
  await prisma.prescription.update({ where: { id: prescription.id }, data: { status: "DRAFT", issuedAt: null } });
  const original = PrescriptionService.getById.bind(PrescriptionService);
  const read = deferred();
  const resume = deferred();
  let intercepted = false;
  t.mock.method(PrescriptionService, "getById", async (...args: Parameters<typeof original>) => {
    const result = await original(...args);
    if (!intercepted) {
      intercepted = true;
      read.resolve();
      await resume.promise;
    }
    return result;
  });
  const actor = { userId: fixture.doctorOneUser.id, role: "DOCTOR" as const };
  const issuing = assert.rejects(
    PrescriptionService.issue(prescription.id, actor),
    (error: { statusCode?: number }) => error.statusCode === 409,
  );
  await read.promise;
  try {
    await PrescriptionService.cancel(prescription.id, actor);
    await settleBackgroundWork();
  } finally {
    resume.resolve();
  }
  await issuing;
  assert.equal((await prisma.prescription.findUniqueOrThrow({ where: { id: prescription.id } })).status, "CANCELLED");
});

test("không phát hành được đơn có thuốc lấy từ kho mà thiếu số lượng", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000703");
  const cookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(cookie, { code: "NO-QTY", name: "Thuốc thiếu số lượng", unitPrice: 0 });
  await receiveViaApi(cookie, medicine.id, 10);
  const { prescription } = await createIssuedPrescription({
    code: "RX-NO-QTY", phone: "0955700703", timeSlotId: fixture.slotOne.id,
    items: [{ medicineName: "Thuốc thiếu số lượng", quantity: null, medicineId: medicine.id }],
  });
  await prisma.prescription.update({ where: { id: prescription.id }, data: { status: "DRAFT", issuedAt: null } });
  await assert.rejects(
    PrescriptionService.issue(prescription.id, { userId: fixture.doctorOneUser.id, role: "DOCTOR" }),
    (error: { statusCode?: number; code?: string }) => error.statusCode === 400 && error.code === "ITEM_QUANTITY_REQUIRED",
  );
  assert.equal((await prisma.prescription.findUniqueOrThrow({ where: { id: prescription.id } })).status, "DRAFT");
});
