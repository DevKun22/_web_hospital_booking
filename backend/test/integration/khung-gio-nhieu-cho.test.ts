import { assert, authCookie, bookingBody, createStoredAppointment, dashboardCall, dateOnly, fixture, http, loginPatient, prisma, ScheduleReconciliationService, test } from "./support/context.js";

// Một khung giờ nhận nhiều người: đủ chỗ thì tự khóa, có người hủy thì mở lại, ai cũng có số thứ tự và giờ dự kiến riêng.

const wideSlot = (capacity = 4, startTime = "13:00", endTime = "14:00") =>
  prisma.doctorTimeSlot.create({ data: { doctorId: fixture.doctorOne.id, date: dateOnly(fixture.appointmentDate), startTime, endTime, capacity } });
const readSlot = (id: string) => prisma.doctorTimeSlot.findUniqueOrThrow({ where: { id } });
const book = (timeSlotId: string, phone: string) => http.request("/api/v1/appointments", { method: "POST", body: bookingBody({ phone, timeSlotId }) });
const publicSlots = async () => (await http.request(`/api/v1/doctors/${fixture.doctorOne.id}/available-slots?date=${fixture.appointmentDate}`)).body.data;
const phones = (count: number, from = 0) => Array.from({ length: count }, (_, index) => `09555${String(20000 + from + index)}`);

test("mười người cùng đặt khung bốn chỗ: đúng bốn người được, mỗi người một số thứ tự và giờ riêng", async () => {
  const slot = await wideSlot();
  const results = await Promise.all(phones(10).map((phone) => book(slot.id, phone)));

  assert.equal(results.filter((item) => item.status === 201).length, 4);
  const refused = results.filter((item) => item.status !== 201);
  assert.ok(refused.every((item) => item.status === 409 && item.body.code === "SLOT_UNAVAILABLE"), JSON.stringify(refused.map((item) => item.body)));
  const saved = await prisma.appointment.findMany({ where: { timeSlotId: slot.id }, orderBy: { queueNumber: "asc" } });
  assert.deepEqual(saved.map((item) => [item.queueNumber, item.startTime, item.endTime]), [
    [1, "13:00", "13:15"], [2, "13:15", "13:30"], [3, "13:30", "13:45"], [4, "13:45", "14:00"],
  ]);
  const full = await readSlot(slot.id);
  assert.deepEqual([full.status, full.bookedCount], ["BOOKED", 4]);
});

test("người chọn giờ thấy số chỗ còn lại; có người hủy thì khung mở lại và số cũ được dùng lại", async () => {
  const slot = await wideSlot(2);
  const shown = async () => (await publicSlots()).find((item: { id: string }) => item.id === slot.id);
  assert.deepEqual([(await shown()).capacity, (await shown()).remaining, (await shown()).nextSeat.startTime], [2, 2, "13:00"]);

  const [first, second] = [await book(slot.id, "0955530001"), await book(slot.id, "0955530002")];
  assert.equal(await shown(), undefined, "đủ chỗ thì không còn trong danh sách đặt");

  const id = first.body.data.appointmentId;
  assert.equal((await http.request(`/api/v1/appointments/${id}/verify-otp`, { method: "POST", body: { otp: first.body.data.debugOtp } })).status, 200);
  const cancelled = await dashboardCall("PATCH", `/api/v1/dashboard/appointments/${id}/cancel`, await authCookie(fixture.adminUser.id, "ADMIN"), { reason: "Người khám báo bận" });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
  const reopened = await shown();
  assert.deepEqual([reopened.remaining, reopened.nextSeat.queueNumber], [1, 1]);

  await book(slot.id, "0955530003");
  const numbers = await prisma.appointment.findMany({ where: { timeSlotId: slot.id }, select: { id: true, queueNumber: true }, orderBy: { queueNumber: "asc" } });
  assert.deepEqual(numbers.map((item) => item.queueNumber), [1, 2]);
  assert.equal(numbers[1]!.id, second.body.data.appointmentId);
});

test("khung một chỗ giữ nguyên như trước: không có số thứ tự, giờ khám là cả khung", async () => {
  const booked = await book(fixture.slotOne.id, "0955530011");
  const saved = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.body.data.appointmentId } });
  assert.deepEqual([saved.queueNumber, saved.startTime, saved.endTime], [null, "09:00", "09:30"]);
  assert.equal((await readSlot(fixture.slotOne.id)).status, "BOOKED");
});

test("khóa khung đã có người: ngừng nhận thêm, người đã đặt giữ lịch; chưa trống thì không xóa được", async () => {
  const slot = await wideSlot();
  await book(slot.id, "0955530021");
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const path = `/api/v1/dashboard/doctor-time-slots/${slot.id}`;
  assert.equal((await dashboardCall("PATCH", `${path}/lock`, cookie, { lockReason: "Họp" })).status, 200);
  assert.equal((await book(slot.id, "0955530022")).status, 409);
  assert.equal((await dashboardCall("DELETE", path, await authCookie(fixture.adminUser.id, "ADMIN"))).status, 409);
  assert.equal((await dashboardCall("PATCH", `${path}/unlock`, cookie)).status, 200);
  assert.equal((await book(slot.id, "0955530023")).status, 201);
  const listed = await dashboardCall("GET", `/api/v1/dashboard/doctor-time-slots?date=${fixture.appointmentDate}&limit=50`, cookie);
  const item = listed.body.data.items.find((entry: { id: string }) => entry.id === slot.id);
  assert.deepEqual([item.capacity, item.bookedCount, item.appointments.map((entry: { queueNumber: number }) => entry.queueNumber)], [4, 2, [1, 2]]);
});

test("đổi lịch trả chỗ ở khung cũ và lấy số ở khung mới", async () => {
  const [from, to] = [await wideSlot(3), await wideSlot(3, "15:00", "16:00")];
  await book(to.id, "0955530031");
  const booking = await book(from.id, "0955530032");
  const id = booking.body.data.appointmentId;
  await http.request(`/api/v1/appointments/${id}/verify-otp`, { method: "POST", body: { otp: booking.body.data.debugOtp } });
  const authorization = `Bearer ${(await loginPatient("0955530032")).accessToken}`;
  const moved = await http.request(`/api/v1/me/appointments/${id}/reschedule`, { method: "POST", headers: { authorization }, body: { timeSlotId: to.id } });
  assert.equal(moved.status, 200, JSON.stringify(moved.body));
  assert.deepEqual([moved.body.data.queueNumber, moved.body.data.startTime], [2, "15:20"]);
  assert.deepEqual([(await readSlot(from.id)).bookedCount, (await readSlot(to.id)).bookedCount], [0, 2]);
});

test("số chỗ của ca phải vừa với độ dài khung; khung mới sinh ra mang đúng số chỗ", async () => {
  const cookie = await authCookie(fixture.adminUser.id, "ADMIN");
  const create = (slotDuration: number, slotCapacity: number) =>
    dashboardCall("POST", "/api/v1/dashboard/doctor-schedules", cookie, { doctorId: fixture.doctorTwo.id, dayOfWeek: 1, startTime: "08:00", endTime: "10:00", slotDuration, slotCapacity });
  const tight = await create(30, 10);
  assert.equal(tight.status, 400);
  assert.equal(tight.body.code, "SLOT_CAPACITY_TOO_HIGH");
  assert.equal((await create(60, 0)).status, 400);
  const created = await create(60, 4);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const slots = await prisma.doctorTimeSlot.findMany({ where: { doctorId: fixture.doctorTwo.id } });
  assert.ok(slots.length > 0 && slots.every((slot) => slot.capacity === 4));
});

test("việc đối chiếu nền sửa số đếm lệch và không mở nhầm khung đang khóa", async () => {
  const [counted, locked] = [await wideSlot(), await wideSlot(2, "16:00", "17:00")];
  await book(counted.id, "0955530041");
  await book(locked.id, "0955530042");
  await prisma.doctorTimeSlot.update({ where: { id: counted.id }, data: { bookedCount: 4, status: "BOOKED" } });
  await prisma.doctorTimeSlot.update({ where: { id: locked.id }, data: { bookedCount: 0, status: "LOCKED" } });
  const before = await ScheduleReconciliationService.reconcile({ repair: false });
  assert.equal(before.findings.length, 2);
  await ScheduleReconciliationService.reconcile({ repair: true });
  const [a, b] = [await readSlot(counted.id), await readSlot(locked.id)];
  assert.deepEqual([a.bookedCount, a.status, b.bookedCount, b.status], [1, "AVAILABLE", 1, "LOCKED"]);
  assert.equal((await ScheduleReconciliationService.reconcile({ repair: false })).findings.length, 0);
});

const finishedVisit = async (phone: string, code: string) => {
  const visit = await createStoredAppointment({ status: "COMPLETED", bookingCode: code, phone });
  await prisma.appointment.update({ where: { id: visit.id }, data: { appointmentDate: dateOnly(new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)), timeSlotId: null } });
  await prisma.doctorTimeSlot.update({ where: { id: fixture.slotTwo.id }, data: { status: "AVAILABLE", bookedCount: 0 } });
  const record = await prisma.medicalRecord.create({ data: { recordCode: `HS-${code}`, appointmentId: visit.id, patientId: visit.patientId!, doctorId: fixture.doctorOne.id, diagnosis: "Viêm họng", symptoms: "Đau họng", treatment: "Uống đủ nước" } });
  return { visit, record, authorization: `Bearer ${(await loginPatient(phone)).accessToken}` };
};
const dayFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("hẹn tái khám: bác sĩ hẹn, người khám thấy khi công bố, được nhắc, đặt một lần và lịch mới trỏ về hồ sơ cũ", async () => {
  const phone = "0955530051";
  const { visit, record, authorization } = await finishedVisit(phone, "TK-1");
  const doctor = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const path = `/api/v1/dashboard/medical-records/${record.id}`;
  const read = async () => (await http.request(`/api/v1/me/appointments/${visit.id}`, { headers: { authorization } })).body.data;

  assert.equal((await dashboardCall("PATCH", path, doctor, { followUpDate: dayFromNow(-10) })).status, 400);
  const saved = await dashboardCall("PATCH", path, doctor, { followUpDate: dayFromNow(14), followUpNote: "Mang theo đơn thuốc" });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  // Nơi khác vừa đổi ngày hẹn thì bản gửi theo nội dung cũ không ghi đè.
  const stale = await dashboardCall("PATCH", path, doctor, { followUpDate: dayFromNow(30), previous: { followUpDate: null } });
  assert.deepEqual([stale.status, stale.body.code], [409, "RECORD_FIELD_CHANGED"]);
  const current = await dashboardCall("PATCH", path, doctor, { followUpNote: "Mang theo đơn thuốc", previous: { followUpNote: "Mang theo đơn thuốc" } });
  assert.equal(current.status, 200, JSON.stringify(current.body));
  assert.equal((await read()).followUp, null, "chưa công bố thì người khám chưa thấy");

  assert.equal((await dashboardCall("PATCH", `${path}/publish`, doctor)).status, 200);
  const offer = (await read()).followUp;
  assert.deepEqual([offer.date, offer.note, offer.canBook, offer.doctor.id], [dayFromNow(14), "Mang theo đơn thuốc", true, fixture.doctorOne.id]);
  const reminders = () => prisma.notification.findMany({ where: { entityId: record.id, type: "APPOINTMENT_REMINDER", cancelledAt: null } });
  assert.equal((await reminders()).length, 1);

  const send = (timeSlotId: string, headers?: Record<string, string>) =>
    http.request("/api/v1/appointments", { method: "POST", ...(headers ? { headers } : {}), body: { ...bookingBody({ phone, timeSlotId }), patientName: "Stored Patient", followUpRecordId: record.id } });
  const stranger = `Bearer ${(await loginPatient("0955530052")).accessToken}`;
  assert.equal((await send(fixture.slotTwo.id, { authorization: stranger })).body.code, "FOLLOW_UP_NOT_FOUND");
  assert.deepEqual([(await readSlot(fixture.slotTwo.id)).bookedCount, (await readSlot(fixture.slotTwo.id)).status], [0, "AVAILABLE"]);

  const booked = await send(fixture.slotOne.id, { authorization });
  assert.equal(booked.status, 201, JSON.stringify(booked.body));
  assert.equal((await reminders()).length, 0, "đã đặt thì thôi nhắc");
  assert.deepEqual([(await read()).followUp.canBook, (await read()).followUp.appointment.id], [false, booked.body.data.appointmentId]);
  const otherDay = await prisma.doctorTimeSlot.create({ data: { doctorId: fixture.doctorOne.id, date: dateOnly(dayFromNow(9)), startTime: "15:00", endTime: "15:30" } });
  assert.equal((await send(otherDay.id, { authorization })).body.code, "FOLLOW_UP_ALREADY_BOOKED");

  const cancelled = await http.request(`/api/v1/me/appointments/${booked.body.data.appointmentId}/cancel`, { method: "POST", headers: { authorization }, body: { reason: "Tôi bận" } });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
  assert.equal((await read()).followUp.canBook, true);
  assert.equal((await reminders()).length, 1, "hủy lịch tái khám thì nhắc lại");
});
