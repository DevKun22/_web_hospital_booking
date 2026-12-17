import { assert, authCookie, bookingBody, dashboardHeaders, fixture, http, prisma, test } from "./support/context.js";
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

test("dashboard policy updates change newly issued OTP and serve only public cache settings", async () => {
  const path = "/api/v1/dashboard/policy";
  const headers = dashboardHeaders(await authCookie(fixture.adminUser.id, "ADMIN"));
  try {
    const anonymous = await http.request(path, { method: "PUT", body: { otpValidityMinutes: 7 } });
    assert.equal(anonymous.status, 401);

    const outsideLimits = await http.request(path, { method: "PUT", headers, body: { otpValidityMinutes: 100 } });
    assert.equal(outsideLimits.status, 400);

    const updated = await http.request(path, { method: "PUT", headers, body: { otpValidityMinutes: 7, otpResendSeconds: 90, slotPollSeconds: 45 } });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.equal(updated.body.data.policy.otpValidityMinutes, 7);

    const login = await http.request("/api/v1/auth/dashboard/login", { method: "POST", body: { email: fixture.adminUser.email, password: fixture.password } });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.data.expiresIn, 420);
    assert.equal(login.body.data.resendAfterSeconds, 90);

    const presentation = await http.request("/api/v1/public/presentation-policy");
    assert.equal(presentation.body.data.slotPollSeconds, 45);
    assert.equal(presentation.body.data.otpValidityMinutes, undefined);
    const audit = await prisma.auditLog.findFirst({ where: { action: "SYSTEM_CONFIGURATION_UPDATED" } });
    assert.equal(audit?.actorId, fixture.adminUser.id);
  } finally {
    await PolicyService.reset();
  }
});
