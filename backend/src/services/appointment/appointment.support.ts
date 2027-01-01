import PolicyService from "../policy.service.js";
import { Prisma } from "../../../generated/prisma/client.js";
import type { AppointmentStatus } from "../../../generated/prisma/enums.js";
import { writeAppointmentLog, type AppointmentLogAction } from "../appointmentLog.service.js";
import { prisma } from "../../config/prisma.js";
import { getBookingHoldMinutes } from "../../config/environment.js";
import { AppError } from "../../utils/appError.js";
import { CODE_PREFIX, generateDatedCode } from "../../utils/datedCode.js";
import NotificationService from "../notification.service.js";
import OutboxEventService from "../outboxEvent.service.js";
import FollowUpService from "../followUp.service.js";
import { releaseSeat } from "./slotSeats.js";
import { appointmentSelect, flattenPatientInfo, type Actor } from "./appointment.shared.js";
export class AppointmentServiceSupport {
  protected async releasePendingAppointment(appointmentId: string) {
    await prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUnique({
        where: { id: appointmentId },
        select: { timeSlotId: true, followUpRecordId: true },
      });

      if (!appointment) return;

      await tx.appointment.delete({ where: { id: appointmentId } });
      if (appointment.timeSlotId) {
        await releaseSeat(tx, appointment.timeSlotId);
      }
      if (appointment.followUpRecordId) await FollowUpService.syncReminder(tx, appointment.followUpRecordId);
    });
  }

  protected async releaseAppointmentSlot(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    knownTimeSlotId?: string | null,
  ) {
    const timeSlotId =
      knownTimeSlotId === undefined
        ? (
            await tx.appointment.findUniqueOrThrow({
              where: { id: appointmentId },
              select: { timeSlotId: true },
            })
          ).timeSlotId
        : knownTimeSlotId;

    if (!timeSlotId) return;

    const detached = await tx.appointment.updateMany({
      where: { id: appointmentId, timeSlotId },
      data: { timeSlotId: null, queueNumber: null },
    });
    if (detached.count !== 1) {
      throw new AppError(
        "Liên kết khung giờ đã thay đổi",
        409,
        "APPOINTMENT_SLOT_CONFLICT",
      );
    }

    await releaseSeat(tx, timeSlotId);

    // Bỏ lịch tái khám thì lời hẹn của bác sĩ còn đó: xếp lại lời nhắc.
    const released = await tx.appointment.findUnique({ where: { id: appointmentId }, select: { followUpRecordId: true } });
    if (released?.followUpRecordId) await FollowUpService.syncReminder(tx, released.followUpRecordId);
  }

  protected getActorScopedAppointmentWhere(id: string, actor?: Actor) {
    const where: Prisma.AppointmentWhereInput = { id };

    if (actor?.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }
    if (actor?.role === "PATIENT") where.patientId = actor.userId;

    return where;
  }

  protected isPendingOtpHoldExpired(appointment: {
    holdExpiresAt: Date | null;
    createdAt: Date;
  }) {
    const deadline =
      appointment.holdExpiresAt ||
      new Date(
        appointment.createdAt.getTime() + getBookingHoldMinutes() * 60 * 1000,
      );
    return deadline.getTime() <= Date.now();
  }

  protected async claimAppointmentTransition(
    tx: Prisma.TransactionClient,
    input: {
      id: string;
      actor?: Actor;
      expectedStatuses: AppointmentStatus[];
      nextStatus: AppointmentStatus;
      data?: Prisma.AppointmentUpdateManyMutationInput;
    },
  ) {
    const where = this.getActorScopedAppointmentWhere(input.id, input.actor);
    const claimed = await tx.appointment.updateMany({
      where: {
        ...where,
        status: { in: input.expectedStatuses },
      },
      data: {
        ...(input.data || {}),
        status: input.nextStatus,
      },
    });

    if (claimed.count === 1) {
      return;
    }

    const appointment = await tx.appointment.findFirst({
      where,
      select: {
        id: true,
        status: true,
      },
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    throw new AppError(
      "Trạng thái lịch hẹn đã thay đổi, vui lòng tải lại dữ liệu",
      409,
      "APPOINTMENT_STATE_CONFLICT",
    );
  }

  protected async createTransitionLog(
    tx: Prisma.TransactionClient,
    input: {
      appointmentId: string;
      action: AppointmentLogAction;
      actor?: Actor;
      note?: string;
    },
  ) {
    await writeAppointmentLog(tx, {
      appointmentId: input.appointmentId,
      action: input.action,
      actorId: input.actor?.userId,
      note: input.note,
    });
  }

  protected async createAppointmentConfirmationNotification(
    tx: Prisma.TransactionClient,
    appointmentId: string,
  ) {
    const appointment = await this.getAppointmentNotificationContext(
      tx,
      appointmentId,
    );
    await OutboxEventService.enqueueAppointmentEmail(
      { appointmentId: appointment.id, kind: "CONFIRMED", dedupeKey: `email:appointment:${appointment.id}:confirmed` },
      tx,
    );

    return NotificationService.create(
      {
        userId: appointment.patientId,
        type: "APPOINTMENT_CONFIRMED",
        title: "Lịch khám đã được xác nhận",
        body: `Lịch ${appointment.bookingCode} ngày ${this.formatNotificationDate(appointment.appointmentDate)} lúc ${appointment.startTime} đã được cơ sở khám xác nhận.`,
        entityType: "APPOINTMENT",
        entityId: appointment.id,
        payload: {
          bookingCode: appointment.bookingCode,
          status: "CONFIRMED",
        },
        dedupeKey: `appointment:${appointment.id}:confirmed`,
      },
      tx,
    );
  }

  protected async createAppointmentCancellationNotification(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    reason?: string,
  ) {
    await this.cancelAppointmentReminders(tx, appointmentId);
    const appointment = await this.getAppointmentNotificationContext(
      tx,
      appointmentId,
    );
    const normalizedReason = reason?.trim();
    await OutboxEventService.enqueueAppointmentEmail(
      { appointmentId: appointment.id, kind: "CANCELLED", dedupeKey: `email:appointment:${appointment.id}:cancelled` },
      tx,
    );

    return NotificationService.create(
      {
        userId: appointment.patientId,
        type: "APPOINTMENT_CANCELLED",
        title: "Lịch khám đã được hủy",
        body: `Lịch ${appointment.bookingCode} ngày ${this.formatNotificationDate(appointment.appointmentDate)} lúc ${appointment.startTime} đã được hủy${normalizedReason ? `: ${normalizedReason}` : "."}`,
        entityType: "APPOINTMENT",
        entityId: appointment.id,
        payload: {
          bookingCode: appointment.bookingCode,
          status: appointment.status,
        },
        dedupeKey: `appointment:${appointment.id}:cancelled`,
      },
      tx,
    );
  }

  protected async createAppointmentReminderNotification(
    tx: Prisma.TransactionClient,
    appointmentId: string,
  ) {
    const appointment = await this.getAppointmentNotificationContext(
      tx,
      appointmentId,
    );
    const appointmentStart = this.getAppointmentStartAt(
      appointment.appointmentDate,
      appointment.startTime,
    );
    const now = new Date();
    if (appointmentStart <= now) return null;

    const scheduledAt = new Date(
      Math.max(
        now.getTime(),
        appointmentStart.getTime() -
          (await PolicyService.get()).reminderLeadMinutes * 60_000,
      ),
    );
    const dateKey = appointment.appointmentDate.toISOString().slice(0, 10);
    // Đặt sát giờ (mốc nhắc gần như ngay lúc này) thì thư xác nhận vừa gửi đã đủ, không gửi thêm thư nhắc.
    if (scheduledAt.getTime() - now.getTime() > 3_600_000) {
      await OutboxEventService.enqueueAppointmentEmail(
        { appointmentId: appointment.id, kind: "REMINDER", dedupeKey: `email:appointment:${appointment.id}:reminder:${dateKey}:${appointment.startTime}`, availableAt: scheduledAt },
        tx,
      );
    }

    return NotificationService.create(
      {
        userId: appointment.patientId,
        type: "APPOINTMENT_REMINDER",
        title: "Sắp đến giờ khám",
        body: `Lịch ${appointment.bookingCode} sẽ diễn ra ngày ${this.formatNotificationDate(appointment.appointmentDate)} lúc ${appointment.startTime}. Vui lòng đến sớm để làm thủ tục.`,
        entityType: "APPOINTMENT",
        entityId: appointment.id,
        payload: {
          bookingCode: appointment.bookingCode,
          status: appointment.status,
        },
        dedupeKey: `appointment:${appointment.id}:reminder:${dateKey}:${appointment.startTime}`,
        scheduledAt,
        expiresAt: appointmentStart,
      },
      tx,
    );
  }

  protected async createAppointmentNoShowNotification(
    tx: Prisma.TransactionClient,
    appointmentId: string,
  ) {
    const appointment = await this.getAppointmentNotificationContext(
      tx,
      appointmentId,
    );

    return NotificationService.create(
      {
        userId: appointment.patientId,
        type: "APPOINTMENT_NO_SHOW",
        title: "Lịch khám được ghi nhận không đến",
        body: `Lịch ${appointment.bookingCode} ngày ${this.formatNotificationDate(appointment.appointmentDate)} lúc ${appointment.startTime} đã được ghi nhận là không đến. Bạn có thể đặt lịch mới trên ứng dụng.`,
        entityType: "APPOINTMENT",
        entityId: appointment.id,
        payload: {
          bookingCode: appointment.bookingCode,
          status: "NO_SHOW",
        },
        dedupeKey: `appointment:${appointment.id}:no-show`,
      },
      tx,
    );
  }

  protected async createAppointmentProgressNotification(
    tx: Prisma.TransactionClient,
    appointmentId: string,
    status: "CHECKED_IN" | "IN_PROGRESS" | "COMPLETED",
  ) {
    const appointment = await this.getAppointmentNotificationContext(
      tx,
      appointmentId,
    );
    const content = {
      CHECKED_IN: {
        type: "APPOINTMENT_CHECKED_IN" as const,
        title: "Bạn đã được tiếp nhận",
        body: `Lịch ${appointment.bookingCode} đã được cơ sở khám tiếp nhận. Vui lòng chờ đến lượt khám.`,
        dedupeSuffix: "checked-in",
      },
      IN_PROGRESS: {
        type: "APPOINTMENT_IN_PROGRESS" as const,
        title: "Buổi khám đã bắt đầu",
        body: `Lịch ${appointment.bookingCode} đã bắt đầu khám. Thông tin chuyên môn sẽ được cập nhật sau khi phát hành.`,
        dedupeSuffix: "in-progress",
      },
      COMPLETED: {
        type: "APPOINTMENT_COMPLETED" as const,
        title: "Bạn đã khám xong",
        body: `Lịch ${appointment.bookingCode} đã khám xong. Bạn có thể theo dõi kết quả, đơn thuốc và hóa đơn trên ứng dụng khi được phát hành.`,
        dedupeSuffix: "completed",
      },
    }[status];

    return NotificationService.create(
      {
        userId: appointment.patientId,
        type: content.type,
        title: content.title,
        body: content.body,
        entityType: "APPOINTMENT",
        entityId: appointment.id,
        payload: {
          bookingCode: appointment.bookingCode,
          status,
        },
        dedupeKey: `appointment:${appointment.id}:${content.dedupeSuffix}`,
      },
      tx,
    );
  }

  protected cancelAppointmentReminders(
    tx: Prisma.TransactionClient,
    appointmentId: string,
  ) {
    return tx.notification.updateMany({
      where: {
        dedupeKey: { startsWith: `appointment:${appointmentId}:reminder:` },
        cancelledAt: null,
      },
      data: { cancelledAt: new Date() },
    });
  }

  protected getAppointmentStartAt(date: Date, startTime: string) {
    const dateOnly = date.toISOString().slice(0, 10);
    return new Date(`${dateOnly}T${startTime}:00+07:00`);
  }

  protected getAppointmentEndAt(date: Date, endTime: string) {
    const dateOnly = date.toISOString().slice(0, 10);
    return new Date(`${dateOnly}T${endTime}:00+07:00`);
  }

  protected getAppointmentNotificationContext(
    tx: Prisma.TransactionClient,
    appointmentId: string,
  ) {
    return tx.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      select: {
        id: true,
        patientId: true,
        bookingCode: true,
        appointmentDate: true,
        startTime: true,
        status: true,
      },
    });
  }

  protected formatNotificationDate(date: Date) {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date);
  }


  protected async getTransitionResult(tx: Prisma.TransactionClient, id: string) {
    return flattenPatientInfo(
      await tx.appointment.findUniqueOrThrow({
        where: { id },
        select: appointmentSelect,
      }),
    );
  }

  protected async generateUniqueBookingCode(tx: Prisma.TransactionClient) {
    for (let index = 0; index < 10; index += 1) {
      const bookingCode = generateDatedCode(CODE_PREFIX.booking);
      const existing = await tx.appointment.findUnique({
        where: { bookingCode },
        select: { id: true },
      });

      if (!existing) {
        return bookingCode;
      }
    }

    throw new AppError("Không thể tạo mã đặt lịch", 500);
  }
}
