import { InvoiceMedicineService, InvoiceService, PrescriptionService, assert, authCookie, createDashboardUser, createMedicineViaApi, createStoredAppointment, dashboardHeaders, fixture, http, prisma, receiveViaApi, test, settleBackgroundWork,
} from "./support/context.js";
import PatientPortalService from "../../src/services/patientPortal.service.js";

// Đơn bổ sung: một hồ sơ khám có thể có nhiều đơn thuốc. Đơn đã phát hành là bất biến; thêm thuốc sau đó là đơn mới.
// Mỗi hồ sơ chỉ có một đơn nháp cùng lúc; thuốc mua ngoài (bác sĩ đánh dấu hoặc ngoài danh mục) không trừ kho, không tính tiền.

const doctorActor = () => ({ userId: fixture.doctorOneUser.id, role: "DOCTOR" as const });

const createRecord = async (bookingCode: string, phone: string, timeSlotId?: string) => {
  const appointment = await createStoredAppointment({ status: "COMPLETED", bookingCode, phone, timeSlotId });
  const record = await prisma.medicalRecord.create({
    data: {
      recordCode: `REC-${bookingCode}`,
      appointmentId: appointment.id,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      status: "DRAFT",
    },
  });
  return { appointment, record };
};

const itemStatuses = async (prescriptionId: string) =>
  (await prisma.prescriptionItem.findMany({ where: { prescriptionId }, orderBy: { sortOrder: "asc" } })).map(
    (item) => item.fulfillmentStatus,
  );

test("a record can get a supplementary prescription once the first is issued, but never two drafts", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000501");
  const pharmacistCookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(pharmacistCookie, { code: "SUP-A", name: "Thuốc A", unitPrice: 1000 });
  await receiveViaApi(pharmacistCookie, medicine.id, 50);
  const { record } = await createRecord("SUP-RECORD-1", "0955700001", fixture.slotTwo.id);
  const line = { medicineName: "Thuốc A", quantity: 2, medicineId: medicine.id };

  const first = await PrescriptionService.createForMedicalRecord(record.id, { items: [line] }, doctorActor());
  await assert.rejects(
    () => PrescriptionService.createForMedicalRecord(record.id, { items: [line] }, doctorActor()),
    (error: { statusCode?: number; code?: string }) => error.statusCode === 409 && error.code === "PRESCRIPTION_DRAFT_EXISTS",
  );

  await PrescriptionService.issue(first.id, doctorActor());
  await settleBackgroundWork();
  const second = await PrescriptionService.createForMedicalRecord(record.id, { items: [line] }, doctorActor());
  assert.notEqual(second.id, first.id);
  await assert.rejects(
    () => PrescriptionService.createForMedicalRecord(record.id, { items: [line] }, doctorActor()),
    (error: { code?: string }) => error.code === "PRESCRIPTION_DRAFT_EXISTS",
  );

  await PrescriptionService.issue(second.id, doctorActor());
  await settleBackgroundWork();
  assert.equal(await prisma.prescription.count({ where: { medicalRecordId: record.id } }), 2);
  const third = await PrescriptionService.createForMedicalRecord(record.id, {}, doctorActor());
  assert.equal(third.status, "DRAFT");
});

test("the database refuses two drafts for one record even without the service check", async () => {
  const { appointment, record } = await createRecord("SUP-RECORD-2", "0955700002", fixture.slotTwo.id);
  const base = {
    medicalRecordId: record.id,
    appointmentId: appointment.id,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    status: "DRAFT" as const,
  };
  await prisma.prescription.create({ data: { ...base, prescriptionCode: "SUP-DRAFT-1" } });
  await assert.rejects(() => prisma.prescription.create({ data: { ...base, prescriptionCode: "SUP-DRAFT-2" } }));
});

test("items without a stock medicine, or marked by the doctor, are bought outside and never billed", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000502");
  const pharmacistCookie = await authCookie(pharmacist.id, "PHARMACIST");
  const stocked = await createMedicineViaApi(pharmacistCookie, { code: "SUP-B", name: "Thuốc B", unitPrice: 2000 });
  const other = await createMedicineViaApi(pharmacistCookie, { code: "SUP-C", name: "Thuốc C", unitPrice: 3000 });
  await receiveViaApi(pharmacistCookie, stocked.id, 50);
  await receiveViaApi(pharmacistCookie, other.id, 50);
  const { appointment, record } = await createRecord("SUP-RECORD-3", "0955700003", fixture.slotTwo.id);

  const prescription = await PrescriptionService.createForMedicalRecord(
    record.id,
    {
      items: [
        { medicineName: "Thuốc B mua ngoài", quantity: 2, medicineId: stocked.id, buyOutside: true },
        { medicineName: "Thuốc ngoài danh mục", quantity: 1 },
        { medicineName: "Thuốc C", quantity: 1, medicineId: other.id },
      ],
    },
    doctorActor(),
  );
  assert.deepEqual(await itemStatuses(prescription.id), ["OUTSIDE", "OUTSIDE", "PENDING"]);

  // Sửa dòng: bỏ đánh dấu mua ngoài của thuốc kho thì chờ dược sĩ cấp; bỏ gắn thuốc kho thì thành mua ngoài.
  const items = await prisma.prescriptionItem.findMany({ where: { prescriptionId: prescription.id }, orderBy: { sortOrder: "asc" } });
  await PrescriptionService.updateItem(prescription.id, items[0].id, { buyOutside: false }, doctorActor());
  await PrescriptionService.updateItem(prescription.id, items[2].id, { medicineId: null }, doctorActor());
  assert.deepEqual(await itemStatuses(prescription.id), ["PENDING", "OUTSIDE", "OUTSIDE"]);

  // Hóa đơn chỉ tính dòng lấy từ kho.
  await PrescriptionService.issue(prescription.id, doctorActor());
  await settleBackgroundWork();
  const invoice = await InvoiceService.createForAppointment(appointment.id, {});
  const medicineLines = invoice.items.filter((line) => line.type === "MEDICINE");
  assert.equal(medicineLines.length, 1);
  assert.equal(medicineLines[0].amount, 4000);

  // Ràng buộc cơ sở dữ liệu: dòng không thuộc kho mà còn chờ cấp là không hợp lệ.
  await assert.rejects(() =>
    prisma.prescriptionItem.create({
      data: { prescriptionId: prescription.id, medicineName: "Dòng lơ lửng", fulfillmentStatus: "PENDING" },
    }),
  );
});

test("a supplementary prescription issued after payment gets its own supplement and is dispensed only once paid", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000503");
  const pharmacistCookie = await authCookie(pharmacist.id, "PHARMACIST");
  const adminCookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const medicine = await createMedicineViaApi(pharmacistCookie, { code: "SUP-D", name: "Thuốc D", unitPrice: 1000 });
  await receiveViaApi(pharmacistCookie, medicine.id, 50);
  const stock = async () => (await prisma.medicine.findUniqueOrThrow({ where: { id: medicine.id } })).stockQuantity;
  const { appointment, record } = await createRecord("SUP-RECORD-4", "0955700004", fixture.slotTwo.id);

  const first = await PrescriptionService.createForMedicalRecord(
    record.id,
    { items: [{ medicineName: "Thuốc D", quantity: 2, medicineId: medicine.id }] },
    doctorActor(),
  );
  await PrescriptionService.issue(first.id, doctorActor());
  await settleBackgroundWork();
  const invoice = await InvoiceService.createForAppointment(appointment.id, {});
  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "PAID", paidAt: new Date() } });

  // Cần thêm thuốc sau khi đã thanh toán: bác sĩ tạo đơn bổ sung, đơn đầu không bị sửa.
  const second = await PrescriptionService.createForMedicalRecord(
    record.id,
    { items: [{ medicineName: "Thuốc D", quantity: 3, medicineId: medicine.id }] },
    doctorActor(),
  );
  await PrescriptionService.issue(second.id, doctorActor());
  await settleBackgroundWork();

  const supplements = await prisma.invoiceSupplement.findMany({ where: { invoiceId: invoice.id } });
  assert.equal(supplements.length, 1);
  assert.equal(supplements[0].amount, 3000);
  assert.equal((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).totalAmount, invoice.totalAmount);

  const dispense = (prescriptionId: string) =>
    http.request(`/api/v1/dashboard/pharmacy/prescriptions/${prescriptionId}/dispense`, {
      method: "POST",
      headers: dashboardHeaders(pharmacistCookie),
      body: { confirmed: true },
    });
  // Chưa thu hóa đơn phụ thì không cấp được đơn bổ sung.
  const refused = await dispense(second.id);
  assert.equal(refused.status, 409);
  assert.equal(refused.body.code, "PAYMENT_REQUIRED");
  assert.equal(await stock(), 50);

  await InvoiceMedicineService.paySupplement(invoice.id, supplements[0].id, { paymentMethod: "CASH" }, fixture.adminUser.id);
  const dispensed = await dispense(second.id);
  assert.equal(dispensed.status, 200, JSON.stringify(dispensed.body));
  assert.equal(await stock(), 47);
  assert.equal((await prisma.prescription.findUniqueOrThrow({ where: { id: second.id } })).dispenseStatus, "DISPENSED");
  void adminCookie;
});

test("cancelling a paid prescription needs a reason and puts the money into the refund queue, supplements included", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000504");
  const pharmacistCookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(pharmacistCookie, { code: "SUP-E", name: "Thuốc E", unitPrice: 1000 });
  await receiveViaApi(pharmacistCookie, medicine.id, 50);
  const { appointment, record } = await createRecord("SUP-RECORD-5", "0955700005", fixture.slotTwo.id);
  const create = (quantity: number) =>
    PrescriptionService.createForMedicalRecord(record.id, { items: [{ medicineName: "Thuốc E", quantity, medicineId: medicine.id }] }, doctorActor());

  const first = await create(2);
  await PrescriptionService.issue(first.id, doctorActor());
  await settleBackgroundWork();
  const invoice = await InvoiceService.createForAppointment(appointment.id, {});
  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "PAID", paymentMethod: "CASH", paidAt: new Date() } });
  const second = await create(3);
  await PrescriptionService.issue(second.id, doctorActor());
  await settleBackgroundWork();

  // Hóa đơn đã trả nhưng còn hóa đơn bổ sung chưa thu vẫn nằm trong "Chưa thanh toán".
  const unpaid = await InvoiceService.list({ status: "UNPAID" });
  assert.equal(unpaid.items.find((item) => item.id === invoice.id)?.amountDue, 3000);

  const supplement = await prisma.invoiceSupplement.findFirstOrThrow({ where: { invoiceId: invoice.id } });
  await InvoiceMedicineService.paySupplement(invoice.id, supplement.id, { paymentMethod: "CASH" }, fixture.adminUser.id);

  await assert.rejects(
    () => PrescriptionService.cancel(second.id, doctorActor()),
    (error: { code?: string }) => error.code === "CANCEL_REASON_REQUIRED",
  );
  await PrescriptionService.cancel(first.id, doctorActor(), "Kê sai thuốc");
  await settleBackgroundWork();
  await PrescriptionService.cancel(second.id, doctorActor(), "Kê sai liều");
  await settleBackgroundWork();

  const queue = await InvoiceService.list({ refundPending: true });
  assert.equal(queue.items.find((item) => item.id === invoice.id)?.refundPendingAmount, 5000);
  assert.equal((await InvoiceMedicineService.prescriptionBilling(second.id)).refundPending, 3000);

  const refunded = await InvoiceMedicineService.recordMedicineRefund(invoice.id, {}, { userId: fixture.adminUser.id, role: "ADMIN" });
  assert.equal(refunded.total, 5000);
  assert.equal((await InvoiceService.list({ refundPending: true })).items.some((item) => item.id === invoice.id), false);
  assert.equal((await InvoiceMedicineService.prescriptionBilling(second.id)).refunded, 3000);
});

test("the patient sees the record's prescriptions with what is owed and what will be refunded", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000505");
  const pharmacistCookie = await authCookie(pharmacist.id, "PHARMACIST");
  const medicine = await createMedicineViaApi(pharmacistCookie, { code: "SUP-F", name: "Thuốc F", unitPrice: 1000 });
  await receiveViaApi(pharmacistCookie, medicine.id, 50);
  const { appointment, record } = await createRecord("SUP-RECORD-6", "0955700006", fixture.slotTwo.id);
  const create = (quantity: number) =>
    PrescriptionService.createForMedicalRecord(record.id, { items: [{ medicineName: "Thuốc F", quantity, medicineId: medicine.id }] }, doctorActor());

  const first = await create(2);
  await PrescriptionService.issue(first.id, doctorActor());
  await settleBackgroundWork();
  const invoice = await InvoiceService.createForAppointment(appointment.id, {});
  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "PAID", paymentMethod: "CASH", paidAt: new Date() } });
  const second = await create(3);
  await PrescriptionService.issue(second.id, doctorActor());
  await settleBackgroundWork();
  await InvoiceMedicineService.syncMedicineLines(second.id, doctorActor());
  await PrescriptionService.cancel(first.id, doctorActor(), "Kê sai thuốc");
  await settleBackgroundWork();
  await prisma.medicalRecord.update({ where: { id: record.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });

  const detail = await PatientPortalService.getMedicalRecord(appointment.patientId!, record.id);
  const byId = new Map(detail.prescriptions.map((item) => [item.id, item]));
  assert.equal(byId.get(first.id)?.billing.refundPending, 2000);
  assert.equal(byId.get(second.id)?.billing.unpaidAtCounter, 3000);
});

test("a stock medicine always keeps the unit of the catalogue, whatever the client sends", async () => {
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000509");
  const cookie = await authCookie(pharmacist.id, "PHARMACIST");
  const sachet = await createMedicineViaApi(cookie, { code: "UNIT-A", name: "Thuốc gói", unit: "gói", unitPrice: 1000 });
  const bottle = await createMedicineViaApi(cookie, { code: "UNIT-B", name: "Thuốc chai", unit: "chai", unitPrice: 1000 });
  const { record } = await createRecord("UNIT-RECORD", "0955700009", fixture.slotTwo.id);
  const created = await PrescriptionService.createForMedicalRecord(
    record.id,
    { items: [{ medicineName: "Thuốc gói", medicineId: sachet.id, quantity: 4, unit: "viên" }] },
    doctorActor(),
  );
  assert.equal(created.items[0].unit, "gói");

  // Đổi sang thuốc khác: đơn vị đổi theo, liều dùng giữ nguyên chữ bác sĩ ghi.
  const swapped = await PrescriptionService.updateItem(created.id, created.items[0].id, { medicineName: "Thuốc chai", medicineId: bottle.id, dosage: "10 ml", quantity: 1, unit: "gói" }, doctorActor());
  assert.deepEqual([swapped.items[0].medicineId, swapped.items[0].unit, swapped.items[0].dosage], [bottle.id, "chai", "10 ml"]);
  const renamed = await PrescriptionService.updateItem(created.id, created.items[0].id, { unit: "viên" }, doctorActor());
  assert.equal(renamed.items[0].unit, "chai");

  const outside = await PrescriptionService.createItem(created.id, { medicineName: "Thuốc ngoài", quantity: 2, unit: "ống" }, doctorActor());
  assert.equal(outside.items.find((item) => item.medicineName === "Thuốc ngoài")?.unit, "ống");
  const added = await PrescriptionService.createItem(created.id, { medicineName: "Thuốc gói", medicineId: sachet.id, quantity: 2, unit: "viên" }, doctorActor());
  assert.equal(added.items.find((item) => item.medicineId === sachet.id)?.unit, "gói");
});
