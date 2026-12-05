import { prisma } from "../config/prisma.js";
import { isDeliverableEmail } from "../utils/deliverableEmail.js";
import EmailService from "./email.service.js";
import { buildAppointmentEmailTemplate, type AppointmentEmailKind } from "./emailTemplates/appointment.template.js";

const KINDS: readonly AppointmentEmailKind[] = ["CONFIRMED", "CANCELLED", "RESCHEDULED", "REMINDER"];

export type AppointmentEmailPayload = { appointmentId: string; kind: AppointmentEmailKind };

export const parseAppointmentEmailPayload = (payload: unknown): AppointmentEmailPayload => {
  const value = payload as Partial<AppointmentEmailPayload> | null;
  if (!value || typeof value.appointmentId !== "string" || !KINDS.includes(value.kind as AppointmentEmailKind)) {
    throw new Error("Invalid appointment email outbox payload");
  }
  return { appointmentId: value.appointmentId, kind: value.kind as AppointmentEmailKind };
};

// Thư được ghi vào hộp đi trong cùng giao dịch đổi trạng thái và gửi sau, nên lúc gửi phải đọc lại lịch: thư không còn đúng
// (đã hủy trước khi kịp gửi xác nhận, lịch nhắc đã đổi hoặc đã qua giờ) thì bỏ, không gửi thông tin cũ.
const isStillRelevant = (
  kind: AppointmentEmailKind,
  appointment: { status: string; confirmedAt: Date | null; appointmentDate: Date; startTime: string },
  now: Date,
) => {
  if (!appointment.confirmedAt) return false;
  if (kind === "CANCELLED") return appointment.status.startsWith("CANCELLED_");
  if (kind === "CONFIRMED") return ["CONFIRMED", "CHECKED_IN", "IN_PROGRESS"].includes(appointment.status);
  if (appointment.status !== "CONFIRMED") return false;
  if (kind === "RESCHEDULED") return true;
  const start = new Date(`${appointment.appointmentDate.toISOString().slice(0, 10)}T${appointment.startTime}:00+07:00`);
  return start > now;
};

class AppointmentEmailService {
  async send({ appointmentId, kind }: AppointmentEmailPayload, now = new Date()) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: {
        id: true,
        bookingCode: true,
        status: true,
        confirmedAt: true,
        patientName: true,
        patientEmail: true,
        appointmentDate: true,
        startTime: true,
        endTime: true,
        cancelledReason: true,
        doctor: { select: { title: true, user: { select: { fullName: true } } } },
        department: { select: { name: true } },
        facility: { select: { name: true, address: true } },
        rescheduledFrom: { select: { bookingCode: true, appointmentDate: true, startTime: true } },
      },
    });
    if (!appointment || !isStillRelevant(kind, appointment, now) || !isDeliverableEmail(appointment.patientEmail)) {
      return false;
    }

    const template = buildAppointmentEmailTemplate(kind, {
      appointmentId: appointment.id,
      bookingCode: appointment.bookingCode,
      patientName: appointment.patientName,
      doctorName: [appointment.doctor.title, appointment.doctor.user.fullName].filter(Boolean).join(" "),
      departmentName: appointment.department.name,
      appointmentDate: appointment.appointmentDate,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
      facility: appointment.facility,
      cancelReason: appointment.cancelledReason,
      previous: appointment.rescheduledFrom,
    });
    await EmailService.sendMail({
      to: appointment.patientEmail,
      subject: template.subject,
      text: template.text,
      html: template.html,
      ...(template.calendar
        ? { attachments: [{ filename: `lich-kham-${appointment.bookingCode}.ics`, content: Buffer.from(template.calendar, "utf8"), contentType: "text/calendar" }] }
        : {}),
    });
    return true;
  }
}

export default new AppointmentEmailService();
