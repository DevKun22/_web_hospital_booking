import { assert, createStoredAppointment, fixture, loginPatient, prisma, test, http } from "./support/context.js";
import PolicyService from "../../src/services/policy.service.js";

// Người khám tự đổi giờ: chỉ lịch của mình, trong hạn, đủ lượt, giữ nguyên người khám và phí.

const slotAt = (startTime: string, endTime: string, offsetDays = 1) => {
  const date = new Date(`${fixture.appointmentDate.slice(0, 10)}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return prisma.doctorTimeSlot.create({ data: { doctorId: fixture.doctorOne.id, date, startTime, endTime } });
};

test("a patient reschedules their own confirmed appointment until the limit is reached", async () => {
  const appointment = await createStoredAppointment({ status: "CONFIRMED", bookingCode: "PRS-1", phone: "0955500001" });
  await prisma.appointment.update({ where: { id: appointment.id }, data: { confirmedAt: new Date() } });
  const authorization = `Bearer ${(await loginPatient(appointment.patientPhone)).accessToken}`;
  const reschedule = (id: string, timeSlotId: string, headers = authorization) =>
    http.request(`/api/v1/me/appointments/${id}/reschedule`, { method: "POST", headers: { authorization: headers }, body: { timeSlotId } });
  const detail = (id: string) => http.request(`/api/v1/me/appointments/${id}`, { headers: { authorization } });

  const before = await detail(appointment.id);
  assert.equal(before.body.data.reschedule.remaining, 2);

  // Người khác không đổi được lịch này.
  const stranger = await createStoredAppointment({ status: "CONFIRMED", bookingCode: "PRS-OTHER", phone: "0955500002", timeSlotId: fixture.slotOne.id });
  const strangerAuth = `Bearer ${(await loginPatient(stranger.patientPhone)).accessToken}`;
  const first = await slotAt("10:00", "10:30");
  assert.equal((await reschedule(appointment.id, first.id, strangerAuth)).status, 404);

  const moved = await reschedule(appointment.id, first.id);
  assert.equal(moved.status, 200, JSON.stringify(moved.body));
  assert.notEqual(moved.body.data.id, appointment.id);
  assert.equal(moved.body.data.status, "CONFIRMED");
  assert.equal(moved.body.data.finalAmount, appointment.finalAmount);
  assert.equal(moved.body.data.reschedule.remaining, 1);
  assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } })).status, "RESCHEDULED");

  const again = await reschedule(moved.body.data.id, (await slotAt("11:00", "11:30")).id);
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(again.body.data.reschedule.remaining, 0);

  const third = await reschedule(again.body.data.id, (await slotAt("13:00", "13:30")).id);
  assert.equal(third.status, 409);
  assert.equal(third.body.code, "PATIENT_RESCHEDULE_LIMIT");
});

test("patient reschedule is refused after the cutoff and when switched off", async () => {
  const appointment = await createStoredAppointment({ status: "CONFIRMED", bookingCode: "PRS-2", phone: "0955500003" });
  const authorization = `Bearer ${(await loginPatient(appointment.patientPhone)).accessToken}`;
  const target = await slotAt("14:00", "14:30");
  const send = () => http.request(`/api/v1/me/appointments/${appointment.id}/reschedule`, { method: "POST", headers: { authorization }, body: { timeSlotId: target.id } });
  try {
    await PolicyService.update({ maxPatientReschedules: 0 });
    assert.equal((await send()).body.code, "PATIENT_RESCHEDULE_DISABLED");
    await PolicyService.reset();

    await prisma.appointment.update({ where: { id: appointment.id }, data: { appointmentDate: new Date("2020-01-01T00:00:00.000Z") } });
    assert.equal((await send()).body.code, "PATIENT_RESCHEDULE_CUTOFF");
  } finally {
    await PolicyService.reset();
  }
});
