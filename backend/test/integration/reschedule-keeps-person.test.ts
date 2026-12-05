import { assert, authCookie, dashboardCall, fixture, prisma, test, createStoredAppointment } from "./support/context.js";

// Đổi lịch tạo bản ghi mới: người khám (người thân) và nơi khám theo khung giờ mới phải đi theo.

test("rescheduling keeps the dependent and takes the facility of the new slot", async () => {
  const appointment = await createStoredAppointment({ status: "CONFIRMED", bookingCode: "RS-DEP-1", phone: "0955600001", timeSlotId: fixture.slotTwo.id });
  const dependent = await prisma.dependentProfile.create({ data: { ownerId: appointment.patientId, fullName: "Con Của Chủ", relationship: "CHILD" } });
  await prisma.appointment.update({ where: { id: appointment.id }, data: { dependentProfileId: dependent.id, patientName: dependent.fullName } });
  const facility = await prisma.facility.create({ data: { name: "Cơ sở thử đổi lịch", slug: "co-so-thu-doi-lich", address: "1 Đường Thử" } });
  await prisma.doctorTimeSlot.update({ where: { id: fixture.slotOne.id }, data: { facilityId: facility.id, status: "AVAILABLE" } });

  const admin = await authCookie(fixture.adminUser.id, "ADMIN");
  const response = await dashboardCall("PATCH", `/api/v1/dashboard/appointments/${appointment.id}/reschedule`, admin, {
    timeSlotId: fixture.slotOne.id,
    reason: "Đổi theo yêu cầu",
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));

  const created = await prisma.appointment.findFirstOrThrow({ where: { rescheduledFromId: appointment.id } });
  assert.equal(created.dependentProfileId, dependent.id);
  assert.equal(created.patientName, "Con Của Chủ");
  assert.equal(created.facilityId, facility.id);
});
