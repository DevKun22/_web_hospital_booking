import { ScheduleReconciliationService, assert, authCookie, createDashboardUser, createStoredAppointment, dashboardCall, fixture, prisma, test } from "./support/context.js";

// Menu lấy mọi số việc bằng một yêu cầu; từng số phải bằng tổng của danh sách mà ô lọc đó mở ra.
const LISTS: Record<string, string> = {
  pendingConfirm: "appointments?status=PENDING_CONFIRM",
  confirmed: "appointments?status=CONFIRMED",
  checkedIn: "appointments?status=CHECKED_IN",
  inProgress: "appointments?status=IN_PROGRESS",
  pendingInvoice: "appointments?status=COMPLETED&billingState=PENDING_INVOICE",
  unpaid: "invoices?status=UNPAID",
  paid: "invoices?status=PAID",
  refundPending: "invoices?refundPending=true",
};
const countsOf = async (cookie: string) => {
  const reply = await dashboardCall("GET", "/api/v1/dashboard/statistics/work-counts", cookie);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.data as Record<string, number>;
};
const assertSameAsLists = async (cookie: string, counts: Record<string, number>) => {
  for (const [key, count] of Object.entries(counts)) {
    const list = await dashboardCall("GET", `/api/v1/dashboard/${LISTS[key]}`, cookie);
    assert.equal(count, list.body.data.pagination.total, key);
  }
};
let nextPhone = 911200000;
// Mỗi lịch một người khám riêng; lịch không cần giữ khung giờ nên trả ra để lịch sau dùng được.
const visit = async (bookingCode: string, status: "PENDING_CONFIRM" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED") => {
  const created = await createStoredAppointment({ status, bookingCode, phone: `0${(nextPhone += 1)}` });
  return prisma.appointment.update({ where: { id: created.id }, data: { timeSlotId: null } });
};
const invoiceFor = async (bookingCode: string, status: "UNPAID" | "PAID", extra: { refundRequestId?: string } = {}) => {
  const appointment = await visit(bookingCode, "COMPLETED");
  return prisma.invoice.create({
    data: {
      invoiceCode: `HD-${bookingCode}`, barcode: `MV-${bookingCode}`, appointmentId: appointment.id, patientId: appointment.patientId,
      totalAmount: 100000, finalAmount: 100000, status, ...extra,
    },
  });
};

test("số việc đang chờ khớp từng danh sách và chỉ gồm phần vai trò được xem", async () => {
  await visit("DEM-CHO-1", "PENDING_CONFIRM");
  await visit("DEM-CHO-2", "PENDING_CONFIRM");
  await visit("DEM-XN", "CONFIRMED");
  await visit("DEM-DEN", "CHECKED_IN");
  await visit("DEM-XONG", "COMPLETED");
  await invoiceFor("DEM-CHUA-TRA", "UNPAID");
  await invoiceFor("DEM-DA-TRA", "PAID");
  await invoiceFor("DEM-CHO-HOAN", "PAID", { refundRequestId: "yeu-cau-hoan-1" });
  const withSupplement = await invoiceFor("DEM-BO-SUNG", "PAID");
  await prisma.invoiceSupplement.create({ data: { supplementCode: "BS-DEM", invoiceId: withSupplement.id, amount: 20000, status: "UNPAID" } });

  const admin = await authCookie(fixture.adminUser.id, "ADMIN");
  const all = await countsOf(admin);
  assert.deepEqual(all, { pendingConfirm: 2, confirmed: 1, inProgress: 0, pendingInvoice: 1, unpaid: 2, paid: 3, refundPending: 1 });
  await assertSameAsLists(admin, all);

  // Bác sĩ chỉ đếm lịch của mình, không thấy số của quầy.
  for (const user of [fixture.doctorOneUser, fixture.doctorTwoUser]) {
    const doctor = await authCookie(user.id, "DOCTOR");
    const own = await countsOf(doctor);
    assert.equal(own.checkedIn, user.id === fixture.doctorOneUser.id ? 1 : 0);
    assert.equal(own.pendingConfirm, undefined);
    await assertSameAsLists(doctor, own);
  }
});

test("người chưa đăng nhập không xem được số việc", async () => {
  assert.equal((await dashboardCall("GET", "/api/v1/dashboard/statistics/work-counts", "")).status, 401);
  const staff = await authCookie((await createDashboardUser("STAFF", "0900000211")).id, "STAFF");
  assert.equal((await countsOf(staff)).pendingConfirm, 0);
});

test("đối soát khung giờ: lịch đã hủy còn giữ chỗ thì trả chỗ, lệch giờ thì chỉ báo", async () => {
  const cancelled = await createStoredAppointment({ status: "CONFIRMED", bookingCode: "DS-HUY", phone: "0911200901", timeSlotId: fixture.slotOne.id });
  await prisma.appointment.update({ where: { id: cancelled.id }, data: { status: "CANCELLED_BY_PATIENT" } });
  const shifted = await createStoredAppointment({ status: "CONFIRMED", bookingCode: "DS-LECH", phone: "0911200902", timeSlotId: fixture.slotTwo.id });
  await prisma.appointment.update({ where: { id: shifted.id }, data: { startTime: "23:15" } });

  const result = await ScheduleReconciliationService.reconcile();
  assert.deepEqual(
    Object.fromEntries(result.findings.map((item) => [item.slotId, item.type])),
    { [fixture.slotOne.id]: "TERMINAL_APPOINTMENT_STILL_LINKED", [fixture.slotTwo.id]: "APPOINTMENT_SLOT_MISMATCH" },
  );
  assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: cancelled.id } })).timeSlotId, null);
  assert.equal((await prisma.doctorTimeSlot.findUniqueOrThrow({ where: { id: fixture.slotOne.id } })).status, "AVAILABLE");
});
