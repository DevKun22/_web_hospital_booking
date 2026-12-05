import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAppointmentEmailTemplate } from "../../src/services/emailTemplates/appointment.template.js";
import { isDeliverableEmail } from "../../src/utils/deliverableEmail.js";

const data = {
  appointmentId: "a1",
  bookingCode: "BK1",
  patientName: "Người <Khám>",
  doctorName: "BS A",
  departmentName: "Khoa nhi",
  appointmentDate: new Date("2026-12-10T00:00:00.000Z"),
  startTime: "08:00",
  endTime: "08:30",
  facility: { name: "Cơ sở A", address: "1 Đường B" },
  previous: { bookingCode: "BK0", appointmentDate: new Date("2026-12-08T00:00:00.000Z"), startTime: "09:00" },
};

test("appointment email shows the visit, escapes input and attaches a Vietnam-time calendar", () => {
  const email = buildAppointmentEmailTemplate("RESCHEDULED", data);
  assert.match(email.text, /10\/12\/2026/);
  assert.match(email.text, /Lịch cũ: 09:00.*08\/12\/2026.*BK0/);
  assert.ok(email.html.includes("Người &lt;Khám&gt;"));
  assert.ok(!email.html.includes("<Khám>"));
  assert.match(email.calendar ?? "", /DTSTART:20261210T010000Z/);
  assert.equal(buildAppointmentEmailTemplate("REMINDER", data).calendar, null);
});

test("reserved domains are never mailed", () => {
  for (const email of ["bn1@load.devkuncare.test", "deleted-1@deleted.invalid", "a@example.com", "a@localhost", "khong-phai-email", ""]) {
    assert.equal(isDeliverableEmail(email), false, email);
  }
  assert.equal(isDeliverableEmail("nguoi.dat@gmail.com"), true);
});
