import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAppointmentEmailTemplate } from "../../src/services/emailTemplates/appointment.template.js";
import { buildOtpEmailTemplate } from "../../src/services/emailTemplates/otpEmail.template.js";
import { buildAccountChangeEmailTemplate } from "../../src/services/emailTemplates/accountChange.template.js";
import { getRuntimeConfig } from "../../src/config/runtimeConfig.js";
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
  assert.equal(email.subject, "Đã đổi lịch khám sang: 08:00, Thứ Năm 10/12");
  assert.ok(email.html.includes("https://www.google.com/maps/search/"));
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

test("email identity stays DevKunCare even with an old sender display name", () => {
  const email = getRuntimeConfig({ RESEND_FROM: "Hospital Booking <no-reply@mail.ngoloi.dev>", MAIL_BRAND_NAME: "Hospital Booking" });
  assert.equal(email.email.from, "DevKunCare <no-reply@mail.ngoloi.dev>");
  assert.equal(email.email.brandName, "DevKunCare");
});

test("OTP subjects explain their purpose and the email contains no action link", () => {
  const booking = buildOtpEmailTemplate({ otp: "123456", purpose: "BOOK_APPOINTMENT", expiresInSeconds: 300 });
  const deletion = buildOtpEmailTemplate({ otp: "123456", purpose: "ACCOUNT_DELETION", expiresInSeconds: 90 });
  assert.equal(booking.subject, "Mã xác thực đặt lịch khám");
  // Dòng xem trước đứng riêng, mã không dính liền chữ trong thân thư.
  assert.match(booking.html, /display:none[^>]*>123456 là mã của bạn, hiệu lực 5 phút\./);
  assert.match(booking.text, /5 phút/);
  assert.match(deletion.subject, /Mã xác nhận xóa tài khoản/);
  assert.match(deletion.text, /90 giây/);
  assert.doesNotMatch(booking.html, /<a\s/i);
});

test("appointment messages use the matching action and self-service reschedule wording", () => {
  const confirmed = buildAppointmentEmailTemplate("CONFIRMED", data);
  const cancelled = buildAppointmentEmailTemplate("CANCELLED", data);
  assert.match(confirmed.text, /kiểm tra điều kiện và số lượt đổi lịch còn lại trong chi tiết lịch hẹn/);
  assert.doesNotMatch(confirmed.text, /liên hệ cơ sở khám/);
  assert.match(cancelled.text, /Tìm lịch khám mới: .*\/dat-lich/);
  assert.match(confirmed.html, /Người được khám/);
});

test("account warning names the old email and never exposes a new password", () => {
  const warning = buildAccountChangeEmailTemplate({
    changes: ["PASSWORD_RESET", "EMAIL_CHANGED"],
    at: new Date("2026-12-21T03:00:00.000Z"),
  });
  assert.equal(warning.subject, "Thông tin tài khoản dashboard vừa thay đổi");
  assert.match(warning.text, /địa chỉ trước khi thay đổi/);
  assert.match(warning.text, /không gửi mật khẩu mới/);
});

test("preview text keeps the brand, the code and the footer apart", () => {
  const { html } = buildOtpEmailTemplate({ otp: "123456", purpose: "PATIENT_PORTAL_LOGIN", expiresInSeconds: 300 });
  // Cách hộp thư ghép chữ: bỏ thẻ không chèn khoảng trắng, chỉ <br> mới tách.
  const flat = html.replace(/>\s+</g, "><").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "");
  assert.doesNotMatch(flat, /DevKunCare123456|123456Email|123456Mã/);
});
