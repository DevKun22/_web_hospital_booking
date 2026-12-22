import { assert, authCookie, dashboardCall, fixture, prisma, test, createStoredAppointment } from "./support/context.js";

// Thư lịch hẹn đi qua hộp đi: chỉ gửi khi thông tin còn đúng và địa chỉ nhận được.

const captureMail = async () => {
  const { default: EmailService } = await import("../../src/services/email.service.js");
  const { default: OutboxEventService } = await import("../../src/services/outboxEvent.service.js");
  const sent: Array<{ to: string; subject: string; text: string; attachments: number }> = [];
  const original = EmailService.sendMail.bind(EmailService);
  EmailService.sendMail = async (input) => {
    sent.push({ to: input.to, subject: input.subject, text: input.text, attachments: input.attachments?.length ?? 0 });
  };
  return { sent, OutboxEventService, restore: () => { EmailService.sendMail = original; } };
};

const prepare = async (bookingCode: string, patientEmail: string) => {
  const appointment = await createStoredAppointment({ status: "PENDING_CONFIRM", bookingCode, phone: "0955700001" });
  return prisma.appointment.update({ where: { id: appointment.id }, data: { patientEmail } });
};

test("confirming and cancelling an appointment emails the booker", async () => {
  const mail = await captureMail();
  try {
    await prisma.outboxEvent.deleteMany();
    const appointment = await prepare("MAIL-1", "nguoi.dat@thu-nghiem.vn");
    const admin = await authCookie(fixture.adminUser.id, "ADMIN");

    const confirmed = await dashboardCall("PATCH", `/api/v1/dashboard/appointments/${appointment.id}/confirm`, admin);
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
    assert.equal(mail.sent.length, 0, "thư không gửi ngay trong yêu cầu");
    await mail.OutboxEventService.dispatchDue(20);
    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0].to, "nguoi.dat@thu-nghiem.vn");
    assert.match(mail.sent[0].subject, /^Đã xác nhận lịch khám: /);
    assert.match(mail.sent[0].text, /MAIL-1/);
    assert.match(mail.sent[0].text, /\/tai-khoan\/lich-hen\//);
    assert.equal(mail.sent[0].attachments, 1);

    const cancelled = await dashboardCall("PATCH", `/api/v1/dashboard/appointments/${appointment.id}/cancel`, admin, { reason: "Bác sĩ đi công tác" });
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    await mail.OutboxEventService.dispatchDue(20);
    assert.equal(mail.sent.length, 2);
    assert.match(mail.sent[1].text, /Lý do hủy: Bác sĩ đi công tác/);

    // Thư nhắc đã hẹn giờ cho lịch vừa hủy: đến hạn cũng không gửi.
    await prisma.outboxEvent.updateMany({ where: { status: "PENDING" }, data: { availableAt: new Date(0) } });
    await mail.OutboxEventService.dispatchDue(20);
    assert.equal(mail.sent.length, 2);
  } finally {
    mail.restore();
  }
});

test("reserved test domains never receive appointment email", async () => {
  const mail = await captureMail();
  try {
    await prisma.outboxEvent.deleteMany();
    const appointment = await prepare("MAIL-2", "bn1@load.devkuncare.test");
    const admin = await authCookie(fixture.adminUser.id, "ADMIN");
    const confirmed = await dashboardCall("PATCH", `/api/v1/dashboard/appointments/${appointment.id}/confirm`, admin);
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
    await mail.OutboxEventService.dispatchDue(20);
    assert.equal(mail.sent.length, 0);
  } finally {
    mail.restore();
  }
});
