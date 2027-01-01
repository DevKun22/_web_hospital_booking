import { Prisma } from "../../generated/prisma/client.js";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { getVietnamToday, parseDateOnly, toDateOnly } from "../utils/time.js";
import NotificationService from "./notification.service.js";

// Tái khám theo hẹn: bác sĩ ghi ngày hẹn và lời dặn trong hồ sơ khám; công bố kết quả thì người khám thấy lời hẹn, được nhắc
// trước vài ngày và đặt lịch ngay từ lời hẹn. Lịch đó trỏ về hồ sơ cũ để bác sĩ mở lại.

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);

/** Nhắc trước ngày hẹn chừng này ngày, lúc 8 giờ sáng. */
const REMIND_DAYS_BEFORE = 3;
/** Lời hẹn đã qua quá lâu thì thôi mời đặt lịch. */
const EXPIRES_DAYS_AFTER = 30;
/** Lịch ở các trạng thái này coi như chưa đặt tái khám. */
const NOT_BOOKED: AppointmentStatus[] = ["CANCELLED_BY_PATIENT", "CANCELLED_BY_DOCTOR", "CANCELLED_BY_ADMIN", "NO_SHOW", "RESCHEDULED"];

const followUpSelect = {
  id: true,
  status: true,
  patientId: true,
  followUpDate: true,
  followUpNote: true,
  doctorId: true,
  doctor: { select: { title: true, departmentId: true, user: { select: { fullName: true } } } },
  appointment: { select: { dependentProfileId: true, patientName: true } },
  followUpAppointments: {
    where: { status: { notIn: NOT_BOOKED } },
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { id: true, bookingCode: true, appointmentDate: true, startTime: true, status: true },
  },
} satisfies Prisma.MedicalRecordSelect;

const dateText = (date: Date) => toDateOnly(date).split("-").reverse().join("/");
const reminderKey = (recordId: string) => `follow-up:${recordId}:`;

const FollowUpService = {
  /** Lời hẹn để hiện cho người khám: null khi bác sĩ không hẹn hoặc kết quả chưa công bố. */
  async forPatient(patientId: string, where: { recordId: string } | { appointmentId: string }, now = new Date()) {
    const record = await prisma.medicalRecord.findFirst({
      where: { patientId, status: "PUBLISHED", followUpDate: { not: null }, ...("recordId" in where ? { id: where.recordId } : { appointmentId: where.appointmentId }) },
      select: followUpSelect,
    });
    if (!record?.followUpDate) return null;
    const [booked] = record.followUpAppointments;
    return {
      recordId: record.id,
      date: toDateOnly(record.followUpDate),
      note: record.followUpNote,
      doctor: { id: record.doctorId, fullName: [record.doctor.title, record.doctor.user.fullName].filter(Boolean).join(" "), departmentId: record.doctor.departmentId },
      patientName: record.appointment.patientName,
      dependentProfileId: record.appointment.dependentProfileId,
      appointment: booked
        ? { id: booked.id, bookingCode: booked.bookingCode, date: toDateOnly(booked.appointmentDate), startTime: booked.startTime }
        : null,
      canBook: !booked && addDays(record.followUpDate, EXPIRES_DAYS_AFTER) >= getVietnamToday(now),
    };
  },

  /** Kiểm lời hẹn khi đặt lịch: đúng tài khoản, đúng người được khám và chưa đặt lần nào còn hiệu lực. */
  async assertBookable(
    tx: Prisma.TransactionClient,
    recordId: string,
    who: { patientId: string | undefined; dependentProfileId: string | null },
  ) {
    const record = who.patientId
      ? await tx.medicalRecord.findFirst({ where: { id: recordId, patientId: who.patientId, status: "PUBLISHED", followUpDate: { not: null } }, select: followUpSelect })
      : null;
    if (!record) throw new AppError("Không tìm thấy lời hẹn tái khám của bạn", 404, "FOLLOW_UP_NOT_FOUND");
    if (record.appointment.dependentProfileId !== who.dependentProfileId) {
      throw new AppError(`Lời hẹn tái khám này dành cho ${record.appointment.patientName}. Hãy chọn đúng người được khám.`, 409, "FOLLOW_UP_WRONG_PATIENT");
    }
    if (record.followUpAppointments.length) {
      throw new AppError("Bạn đã đặt lịch tái khám theo lời hẹn này", 409, "FOLLOW_UP_ALREADY_BOOKED");
    }
  },

  /** Đổi chuỗi ngày của bác sĩ thành ngày hẹn hợp lệ: sau ngày khám và không quá một năm. */
  parseDate(value: string | null | undefined, visitDate: Date) {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const date = parseDateOnly(value);
    if (date <= visitDate) throw new AppError("Ngày hẹn tái khám phải sau ngày khám", 400, "FOLLOW_UP_DATE_INVALID");
    if (date > addDays(visitDate, 366)) throw new AppError("Ngày hẹn tái khám tối đa một năm sau ngày khám", 400, "FOLLOW_UP_DATE_INVALID");
    return date;
  },

  /** Xếp lại lời nhắc theo hồ sơ hiện tại. Gọi khi công bố, khi bác sĩ đổi lời hẹn và khi lịch tái khám được đặt hoặc bỏ. */
  async syncReminder(tx: Prisma.TransactionClient, recordId: string, now = new Date()) {
    const record = await tx.medicalRecord.findUnique({ where: { id: recordId }, select: followUpSelect });
    if (!record) return;
    const wanted = record.status === "PUBLISHED" && record.followUpDate && !record.followUpAppointments.length ? record.followUpDate : null;
    const key = wanted ? `${reminderKey(recordId)}${toDateOnly(wanted)}` : null;
    await tx.notification.updateMany({
      where: { dedupeKey: { startsWith: reminderKey(recordId), ...(key ? { not: key } : {}) }, publishedAt: null, cancelledAt: null },
      data: { cancelledAt: now },
    });
    if (!wanted || !key) return;
    const scheduledAt = new Date(`${toDateOnly(addDays(wanted, -REMIND_DAYS_BEFORE))}T08:00:00+07:00`);
    // Hẹn sát ngày thì thông báo có kết quả khám vừa gửi đã đủ, không nhắc thêm.
    if (scheduledAt <= now) return;
    const revived = await tx.notification.updateMany({ where: { dedupeKey: key, publishedAt: null }, data: { cancelledAt: null } });
    if (revived.count) return;
    await NotificationService.create(
      {
        userId: record.patientId,
        type: "APPOINTMENT_REMINDER",
        title: "Sắp đến ngày tái khám",
        body: `Bác sĩ hẹn ${record.appointment.patientName} tái khám ngày ${dateText(wanted)}. Mở kết quả khám để đặt lịch.`,
        entityType: "MEDICAL_RECORD",
        entityId: recordId,
        payload: { followUpDate: toDateOnly(wanted) },
        dedupeKey: key,
        scheduledAt,
        expiresAt: addDays(wanted, 1),
      },
      tx,
    );
  },
};

export default FollowUpService;
