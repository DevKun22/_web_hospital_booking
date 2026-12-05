import { assert, bookingBody, fixture, http, prisma, test } from "./support/context.js";
import PolicyService from "../../src/services/policy.service.js";

// Khoảng đặt trực tuyến theo chính sách: ngày chưa mở không hiện giờ và không đặt được.

test("slots beyond the open days are hidden and refused", async () => {
  const far = new Date(`${fixture.appointmentDate}T00:00:00.000Z`);
  far.setUTCDate(far.getUTCDate() + 20);
  const farDate = far.toISOString().slice(0, 10);
  const slot = await prisma.doctorTimeSlot.create({ data: { doctorId: fixture.doctorOne.id, date: far, startTime: "09:00", endTime: "09:30" } });
  const list = () => http.request(`/api/v1/doctors/${fixture.doctorOne.id}/available-slots?date=${farDate}`);
  try {
    assert.deepEqual((await list()).body.data, []);
    const refused = await http.request("/api/v1/appointments", { method: "POST", body: { ...bookingBody({ phone: "0955400001", timeSlotId: slot.id }), termsAccepted: true } });
    assert.equal(refused.body.code, "BOOKING_NOT_OPEN", JSON.stringify(refused.body));

    await PolicyService.update({ bookingOpenDays: 40 });
    assert.equal((await list()).body.data.length, 1);
    const window = await http.request("/api/v1/booking-window");
    assert.equal(window.body.data.openDays, 40);
  } finally {
    await PolicyService.reset();
  }
});
