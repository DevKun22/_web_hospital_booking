import {
  assert, authCookie, createIssuedPrescription, createPayableInvoice, createStoredAppointment, dashboardHeaders, fixture, http,
  InvoiceService, PrescriptionService, prisma, test,
} from "./support/context.js";

const { default: DoctorTimeSlotService } = await import("../../src/services/doctorTimeSlot.service.js");
const { default: DoctorScheduleService } = await import("../../src/services/doctorSchedule.service.js");
const { default: SlotPlannerService } = await import("../../src/services/slotPlanner.service.js");
const { default: OutboxEventService } = await import("../../src/services/outboxEvent.service.js");

// Hai người thao tác cùng lúc: việc khác chen vào đúng giữa lúc máy chủ đọc để kiểm tra và lúc ghi.
type Method = (...args: never[]) => Promise<unknown>;
function interleave(t: { after: (fn: () => void) => void }, target: object, method: string, other: () => Promise<unknown>) {
  const holder = target as Record<string, Method>;
  const original = holder[method];
  let done = false;
  t.after(() => { holder[method] = original; });
  holder[method] = async (...args: never[]) => {
    const result = await original.apply(target, args);
    if (!done) {
      done = true;
      await other();
    }
    return result;
  };
}

const doctor = () => ({ userId: fixture.doctorOneUser.id, role: "DOCTOR" as const });
const conflict = (code: string) => (error: { statusCode?: number; code?: string }) => error.statusCode === 409 && error.code === code;

async function bookSlotOne() {
  await prisma.doctorTimeSlot.update({ where: { id: fixture.slotOne.id }, data: { status: "BOOKED" } });
  return createStoredAppointment({ bookingCode: "CUNG-LUC-1", phone: "0955701001", timeSlotId: fixture.slotOne.id, status: "CONFIRMED" });
}

test("khóa, đổi trạng thái hoặc xóa khung giờ vừa có người đặt đều bị chặn", async (t) => {
  let appointmentId = "";
  interleave(t, prisma.doctorTimeSlot, "findUnique", async () => { appointmentId = (await bookSlotOne()).id; });
  await assert.rejects(DoctorTimeSlotService.lock(fixture.slotOne.id, "Nghỉ", doctor()), conflict("SLOT_STATE_CONFLICT"));
  const slot = await prisma.doctorTimeSlot.findUniqueOrThrow({ where: { id: fixture.slotOne.id } });
  assert.equal(slot.status, "BOOKED");
  assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).timeSlotId, slot.id);
});

test("xóa khung giờ vừa có người đặt không làm lịch mất giờ khám", async (t) => {
  let appointmentId = "";
  interleave(t, prisma.doctorTimeSlot, "findUnique", async () => { appointmentId = (await bookSlotOne()).id; });
  await assert.rejects(DoctorTimeSlotService.delete(fixture.slotOne.id), conflict("SLOT_STATE_CONFLICT"));
  assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })).timeSlotId, fixture.slotOne.id);
});

async function draftPrescription(code: string) {
  const { prescription } = await createIssuedPrescription({ code, phone: "0955701002", timeSlotId: fixture.slotOne.id, items: [{ medicineName: "Thuốc A", quantity: 1 }] });
  await prisma.prescription.update({ where: { id: prescription.id }, data: { status: "DRAFT", issuedAt: null } });
  return prescription.id;
}

test("không thêm, sửa, xóa được thuốc của đơn vừa phát hành ở nơi khác", async (t) => {
  const id = await draftPrescription("CUNG-LUC-RX1");
  interleave(t, PrescriptionService, "ensureDraft", () => PrescriptionService.issue(id, doctor()));
  await assert.rejects(PrescriptionService.createItem(id, { medicineName: "Thuốc B", quantity: 2 }, doctor()), conflict("PRESCRIPTION_STATE_CONFLICT"));
  const stored = await prisma.prescription.findUniqueOrThrow({ where: { id }, include: { items: true } });
  assert.equal(stored.status, "ISSUED");
  assert.deepEqual(stored.items.map((item) => item.medicineName), ["Thuốc A"]);
});

test("phát hành đơn dừng lại khi dòng thuốc vừa được thêm sau lúc kiểm kho", async (t) => {
  const id = await draftPrescription("CUNG-LUC-RX2");
  interleave(t, PrescriptionService, "ensureDraft", () =>
    prisma.prescriptionItem.create({ data: { prescriptionId: id, medicineName: "Thuốc B", quantity: 2, sortOrder: 1, fulfillmentStatus: "OUTSIDE" } }));
  await assert.rejects(PrescriptionService.issue(id, doctor()), conflict("PRESCRIPTION_STATE_CONFLICT"));
  assert.equal((await prisma.prescription.findUniqueOrThrow({ where: { id } })).status, "DRAFT");
});

test("chỉnh giảm trừ tính trên tổng tiền mới nhất khi tiền thuốc vừa được cộng vào", async () => {
  const { invoice } = await createPayableInvoice({ bookingCode: "CUNG-LUC-INV", phone: "0955701003" });
  let adjusted: Promise<unknown> | undefined;
  // Giao dịch cộng tiền giữ khóa hóa đơn; lượt chỉnh giảm trừ bắt đầu trong lúc đó phải chờ rồi mới đọc số tiền.
  await prisma.$transaction(async (tx) => {
    await tx.invoice.update({ where: { id: invoice.id }, data: { totalAmount: { increment: 50_000 }, finalAmount: { increment: 50_000 } } });
    adjusted = InvoiceService.updateFinancials(invoice.id, {});
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  await adjusted;
  const stored = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
  assert.equal(stored.finalAmount, stored.totalAmount - stored.bhytDiscount);
});

test("hồ sơ khám: ô vừa bị nơi khác sửa thì không ghi đè, ô khác vẫn lưu được", async () => {
  const { prescription } = await createIssuedPrescription({ code: "CUNG-LUC-HS", phone: "0955701004", timeSlotId: fixture.slotOne.id, items: [{ medicineName: "Thuốc A", quantity: 1 }] });
  const { medicalRecordId } = await prisma.prescription.findUniqueOrThrow({ where: { id: prescription.id }, select: { medicalRecordId: true } });
  await prisma.medicalRecord.update({ where: { id: medicalRecordId }, data: { diagnosis: "Bản trên web", symptoms: "ho" } });
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const save = (body: object) => http.request(`/api/v1/dashboard/medical-records/${medicalRecordId}`, { method: "PATCH", headers: dashboardHeaders(cookie), body });

  const stale = await save({ diagnosis: "Bản trên app", previous: { diagnosis: null } });
  assert.equal(stale.status, 409, JSON.stringify(stale.body));
  assert.equal(stale.body.code, "RECORD_FIELD_CHANGED");
  assert.equal((await save({ symptoms: "ho, sốt", previous: { symptoms: "ho" } })).status, 200);
  // Gửi lại đúng nội dung đã lưu (mạng rớt lúc nhận trả lời) không bị coi là xung đột.
  assert.equal((await save({ symptoms: "ho, sốt", previous: { symptoms: "ho" } })).status, 200);
  const stored = await prisma.medicalRecord.findUniqueOrThrow({ where: { id: medicalRecordId } });
  assert.deepEqual([stored.diagnosis, stored.symptoms], ["Bản trên web", "ho, sốt"]);
});

test("đổi lịch tuần hỏng giữa chừng thì ca và khung giờ cũ còn nguyên", async (t) => {
  const schedule = await prisma.doctorSchedule.create({ data: { doctorId: fixture.slotOne.doctorId, dayOfWeek: 6, startTime: "01:00", endTime: "02:00", slotDuration: 30 } });
  await SlotPlannerService.refreshDoctor(schedule.doctorId);
  const slots = () => prisma.doctorTimeSlot.count({ where: { scheduleId: schedule.id } });
  const before = await slots();
  assert.ok(before > 0);
  const original = SlotPlannerService.refreshDoctor;
  t.after(() => { SlotPlannerService.refreshDoctor = original; });
  SlotPlannerService.refreshDoctor = async () => { throw new Error("mất kết nối"); };
  await assert.rejects(DoctorScheduleService.update(schedule.id, { startTime: "03:00", endTime: "04:00" }), /mất kết nối/);
  assert.equal(await slots(), before);
  assert.equal((await prisma.doctorSchedule.findUniqueOrThrow({ where: { id: schedule.id } })).startTime, "01:00");
});

test("lập hóa đơn lỗi lúc hoàn tất khám thì hàng đợi tự lập lại", async (t) => {
  const appointment = await createStoredAppointment({ bookingCode: "CUNG-LUC-HT", phone: "0955701005", timeSlotId: fixture.slotOne.id, status: "CHECKED_IN" });
  await prisma.appointment.update({ where: { id: appointment.id }, data: { status: "IN_PROGRESS" } });
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const original = InvoiceService.createForAppointment;
  t.after(() => { InvoiceService.createForAppointment = original; });
  InvoiceService.createForAppointment = async () => { throw new Error("mất kết nối"); };
  const response = await http.request(`/api/v1/dashboard/appointments/${appointment.id}/complete`, { method: "PATCH", headers: dashboardHeaders(cookie), body: {} });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(await prisma.invoice.count({ where: { appointmentId: appointment.id } }), 0);

  InvoiceService.createForAppointment = original;
  await OutboxEventService.dispatchDue(50, new Date(Date.now() + 60 * 60_000));
  assert.equal(await prisma.invoice.count({ where: { appointmentId: appointment.id } }), 1);
});
