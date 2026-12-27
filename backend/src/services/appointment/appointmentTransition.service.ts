import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { isSlotStartInPastVietnamTime } from "../../utils/time.js";
import BookingLimits from "./bookingLimits.js";
import PatientReschedule from "./patientReschedule.js";
import MedicalRecordService from "../medicalRecord.service.js";
import NotificationService from "../notification.service.js";
import OutboxEventService from "../outboxEvent.service.js";
import PrescriptionService from "../prescription.service.js";
import StaffNotificationService from "../staffNotification.service.js";
import {
  DASHBOARD_CANCEL_ALLOWED_STATUSES,
  type Actor,
  type RescheduleAppointmentInput,
} from "./appointment.shared.js";
import { AppointmentServiceSupport } from "./appointment.support.js";
import { runInBackground } from "../../utils/backgroundWork.js";
export class AppointmentTransitionUseCases extends AppointmentServiceSupport {
  async confirm(id: string, actor: Actor) {
    const transition = await prisma.$transaction(async (tx) => {
      await this.claimAppointmentTransition(tx, {
        id,
        actor,
        expectedStatuses: ["PENDING_CONFIRM"],
        nextStatus: "CONFIRMED",
        data: { confirmedAt: new Date() },
      });
      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: "CONFIRMED",
        actor,
        note: "Lịch hẹn đã được xác nhận",
      });
      const notification = await this.createAppointmentConfirmationNotification(
        tx,
        id,
      );
      const reminder = await this.createAppointmentReminderNotification(tx, id);
      const appointment = await this.getTransitionResult(tx, id);
      return {
        appointment,
        notificationId: notification.id,
        dueReminderId: reminder?.publishedAt ? reminder.id : null,
      };
    });

    runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(id, "CONFIRMED", { actorId: actor.userId }));
    return transition.appointment;
  }

  async cancel(id: string, reason: string, actor: Actor) {
    const cancelStatus =
      actor.role === "DOCTOR" ? "CANCELLED_BY_DOCTOR" : "CANCELLED_BY_ADMIN";
    const cancelAction =
      actor.role === "DOCTOR" ? "CANCELLED_BY_DOCTOR" : "CANCELLED_BY_ADMIN";

    // Đang khám thì đã có hồ sơ: chỉ quản trị được hủy; bác sĩ kết thúc ca bằng "Hoàn tất khám".
    const canCancelExam = actor.role === "ADMIN";

    const transition = await prisma.$transaction(async (tx) => {
      if (!canCancelExam) {
        const current = await tx.appointment.findFirst({ where: this.getActorScopedAppointmentWhere(id, actor), select: { status: true } });
        if (current?.status === "IN_PROGRESS") {
          throw new AppError("Bác sĩ đang khám nên chỉ quản trị mới hủy được lịch này.", 409, "APPOINTMENT_IN_EXAM");
        }
      }
      await this.claimAppointmentTransition(tx, {
        id,
        actor,
        expectedStatuses: DASHBOARD_CANCEL_ALLOWED_STATUSES.filter((status) => canCancelExam || status !== "IN_PROGRESS"),
        nextStatus: cancelStatus,
        data: {
          cancelledAt: new Date(),
          cancelledByRole: actor.role,
          cancelledById: actor.userId,
          cancelledReason: reason,
        },
      });

      await this.releaseAppointmentSlot(tx, id);

      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: cancelAction,
        actor,
        note: reason,
      });

      const notification = await this.createAppointmentCancellationNotification(
        tx,
        id,
        reason,
      );

      const appointment = await this.getTransitionResult(tx, id);
      return { appointment, notificationId: notification.id };
    });

    runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(id, "CANCELLED", { actorId: actor.userId }));
    return transition.appointment;
  }

  async reschedule(
    id: string,
    input: RescheduleAppointmentInput,
    actor: Actor,
  ) {
    const reason = input.reason.trim();
    const transition = await prisma.$transaction(async (tx) => {
      // Người khám tự đổi: khóa theo tài khoản trước khi đọc, để hai yêu cầu đồng thời không cùng vượt số lượt hay trùng giờ.
      if (actor.role === "PATIENT") await BookingLimits.lockAccount(tx, actor.userId);
      const current = await tx.appointment.findFirst({
        where: {
          ...this.getActorScopedAppointmentWhere(id, actor),
          status: "CONFIRMED",
        },
        include: { patientInfo: true },
      });
      if (!current) {
        throw new AppError(
          "Chỉ có thể đổi lịch đã được xác nhận",
          409,
          "APPOINTMENT_STATE_CONFLICT",
        );
      }

      const targetSlot = await tx.doctorTimeSlot.findUnique({
        where: { id: input.timeSlotId },
        select: {
          id: true,
          doctorId: true,
          date: true,
          startTime: true,
          endTime: true,
          status: true,
          facilityId: true,
          appointment: { select: { id: true } },
        },
      });
      if (
        !targetSlot ||
        targetSlot.doctorId !== current.doctorId ||
        targetSlot.status !== "AVAILABLE" ||
        targetSlot.appointment ||
        isSlotStartInPastVietnamTime(targetSlot.date, targetSlot.startTime)
      ) {
        throw new AppError(
          "Khung giờ đổi lịch không khả dụng hoặc không thuộc bác sĩ hiện tại",
          409,
          "APPOINTMENT_SLOT_CONFLICT",
        );
      }

      if (actor.role === "PATIENT") await PatientReschedule.assertAllowed(tx, current, targetSlot);

      const reserved = await tx.doctorTimeSlot.updateMany({
        where: {
          id: targetSlot.id,
          doctorId: current.doctorId,
          status: "AVAILABLE",
        },
        data: { status: "BOOKED" },
      });
      if (reserved.count !== 1) {
        throw new AppError(
          "Khung giờ đổi lịch vừa được người khác chọn",
          409,
          "APPOINTMENT_SLOT_CONFLICT",
        );
      }

      const claimed = await tx.appointment.updateMany({
        where: {
          id: current.id,
          status: "CONFIRMED",
          timeSlotId: current.timeSlotId,
        },
        data: {
          status: "RESCHEDULED",
          timeSlotId: null,
        },
      });
      if (claimed.count !== 1) {
        throw new AppError(
          "Lịch hẹn đã thay đổi, vui lòng tải lại dữ liệu",
          409,
          "APPOINTMENT_STATE_CONFLICT",
        );
      }

      if (current.timeSlotId) {
        await tx.doctorTimeSlot.update({
          where: { id: current.timeSlotId },
          data: { status: "AVAILABLE", lockReason: null },
        });
      }
      await this.cancelAppointmentReminders(tx, current.id);
      await this.createTransitionLog(tx, {
        appointmentId: current.id,
        action: "RESCHEDULED",
        actor,
        note: reason,
      });

      const rescheduledAt = new Date();
      const created = await tx.appointment.create({
        data: {
          bookingCode: await this.generateUniqueBookingCode(tx),
          appointmentDate: targetSlot.date,
          startTime: targetSlot.startTime,
          endTime: targetSlot.endTime,
          status: "CONFIRMED",
          reason: current.reason,
          patientName: current.patientName,
          patientPhone: current.patientPhone,
          patientEmail: current.patientEmail,
          // Lịch mới mang theo thông tin người khám của lịch cũ.
          patientInfo: current.patientInfo
            ? {
                create: {
                  gender: current.patientInfo.gender,
                  dateOfBirth: current.patientInfo.dateOfBirth,
                  address: current.patientInfo.address,
                  cccd: current.patientInfo.cccd,
                  hasBHYT: current.patientInfo.hasBHYT,
                  healthInsuranceCode: current.patientInfo.healthInsuranceCode,
                  registeredHospital: current.patientInfo.registeredHospital,
                  allergies: current.patientInfo.allergies,
                  medicalHistory: current.patientInfo.medicalHistory,
                  familyHistory: current.patientInfo.familyHistory,
                  healthConsentAt: current.patientInfo.healthConsentAt,
                  healthConsentVersion: current.patientInfo.healthConsentVersion,
                },
              }
            : { create: {} },
          estimatedPrice: current.estimatedPrice,
          serviceFee: current.serviceFee,
          bhytDiscount: current.bhytDiscount,
          finalAmount: current.finalAmount,
          patientId: current.patientId,
          // Giữ đúng người khám: thiếu trường này thì lịch của người thân biến thành của chủ tài khoản.
          dependentProfileId: current.dependentProfileId,
          // Nơi khám đi theo khung giờ mới, như khi đặt lịch.
          facilityId: targetSlot.facilityId,
          doctorId: current.doctorId,
          departmentId: current.departmentId,
          packageId: current.packageId,
          timeSlotId: targetSlot.id,
          rescheduledFromId: current.id,
          rescheduledReason: reason,
          rescheduledAt,
          confirmedAt: rescheduledAt,
        },
        select: { id: true, bookingCode: true },
      });
      await this.createTransitionLog(tx, {
        appointmentId: created.id,
        action: "RESCHEDULED",
        actor,
        note: `Đổi từ lịch ${current.bookingCode}: ${reason}`,
      });

      await OutboxEventService.enqueueAppointmentEmail(
        { appointmentId: created.id, kind: "RESCHEDULED", dedupeKey: `email:appointment:${created.id}:rescheduled` },
        tx,
      );

      const notification = await NotificationService.create(
        {
          userId: current.patientId,
          type: "APPOINTMENT_RESCHEDULED",
          title: "Lịch khám đã được đổi",
          body: `Lịch ${current.bookingCode} đã được đổi sang mã ${created.bookingCode}, ngày ${this.formatNotificationDate(targetSlot.date)} lúc ${targetSlot.startTime}.`,
          entityType: "APPOINTMENT",
          entityId: created.id,
          payload: {
            previousAppointmentId: current.id,
            previousBookingCode: current.bookingCode,
            bookingCode: created.bookingCode,
            status: "CONFIRMED",
          },
          dedupeKey: `appointment:${current.id}:rescheduled:${created.id}`,
        },
        tx,
      );
      const reminder = await this.createAppointmentReminderNotification(
        tx,
        created.id,
      );
      const appointment = await this.getTransitionResult(tx, created.id);
      return {
        appointment,
        notificationId: notification.id,
        dueReminderId: reminder?.publishedAt ? reminder.id : null,
      };
    });

    runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(transition.appointment.id, "RESCHEDULED", { actorId: actor.userId }));
    return transition.appointment;
  }

  async checkIn(id: string, actor: Actor) {
    const transition = await prisma.$transaction(async (tx) => {
      await this.claimAppointmentTransition(tx, {
        id,
        actor,
        expectedStatuses: ["CONFIRMED"],
        nextStatus: "CHECKED_IN",
      });
      await this.cancelAppointmentReminders(tx, id);
      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: "CHECKED_IN",
        actor,
        note: "Đã tiếp đón tại cơ sở khám",
      });
      const notification = await this.createAppointmentProgressNotification(
        tx,
        id,
        "CHECKED_IN",
      );
      const appointment = await this.getTransitionResult(tx, id);
      return { appointment, notificationId: notification.id };
    });

    runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(id, "CHECKED_IN", { actorId: actor.userId }));
    return transition.appointment;
  }

  async start(id: string, actor: Actor) {
    const transition = await prisma.$transaction(async (tx) => {
      await this.claimAppointmentTransition(tx, {
        id,
        actor,
        expectedStatuses: ["CHECKED_IN"],
        nextStatus: "IN_PROGRESS",
      });
      await MedicalRecordService.ensureForAppointment(id, tx);
      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: "IN_PROGRESS",
        actor,
        note: "Bắt đầu khám và tạo hồ sơ khám",
      });
      const notification = await this.createAppointmentProgressNotification(
        tx,
        id,
        "IN_PROGRESS",
      );
      const appointment = await this.getTransitionResult(tx, id);
      return { appointment, notificationId: notification.id };
    });

    return transition.appointment;
  }

  // Bác sĩ hoàn tất khám thì đơn nháp đã có thuốc được phát hành luôn, để dược sĩ thấy đơn và tiền thuốc vào hóa đơn.
  // Kho không đủ thì báo STOCK_SHORT_ACK_REQUIRED, web và app hỏi lại rồi gửi kèm xác nhận. Lỗi ở đơn thì chưa hoàn tất.
  private async issueDraftBeforeComplete(id: string, actor: Actor, acknowledgeShortage: boolean) {
    if (actor.role !== "DOCTOR") return;
    const draft = await prisma.prescription.findFirst({
      where: {
        status: "DRAFT",
        items: { some: {} },
        medicalRecord: { appointment: { ...this.getActorScopedAppointmentWhere(id, actor), status: "IN_PROGRESS" } },
      },
      select: { id: true },
    });
    if (draft) await PrescriptionService.issue(draft.id, actor, { acknowledgeShortage });
  }

  async complete(id: string, actor: Actor, options: { acknowledgeShortage?: boolean } = {}) {
    await this.issueDraftBeforeComplete(id, actor, options.acknowledgeShortage === true);
    const transition = await prisma.$transaction(async (tx) => {
      await this.claimAppointmentTransition(tx, {
        id,
        actor,
        expectedStatuses: ["IN_PROGRESS"],
        nextStatus: "COMPLETED",
        data: { completedAt: new Date() },
      });
      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: "COMPLETED",
        actor,
        note: "Hoàn thành khám",
      });
      const notification = await this.createAppointmentProgressNotification(
        tx,
        id,
        "COMPLETED",
      );
      const invoiceEvent = await OutboxEventService.enqueueAppointmentInvoice(id, tx);
      const appointment = await this.getTransitionResult(tx, id);
      return { appointment, notificationId: notification.id, invoiceEventId: invoiceEvent.id };
    });

    // Hóa đơn (phí khám + tiền thuốc đã kê) tự tạo ngay sau khi khám xong rồi mới báo quầy thu; bác sĩ không phải đợi.
    // Việc lập hóa đơn đã nằm trong hàng đợi nên lỡ dở thì tự làm lại.
    runInBackground("invoice after completion", async () => {
      try {
        await OutboxEventService.dispatchById(transition.invoiceEventId);
      } finally {
        await StaffNotificationService.notifyAppointmentEvent(id, "COMPLETED", { actorId: actor.userId, includeDoctor: false, includeReception: true });
      }
    });
    return transition.appointment;
  }

  // Chỉ ghi "không đến" khi đã tới giờ hẹn và người khám chưa được tiếp nhận.
  async markNoShow(id: string, actor?: Actor, note = "Người khám không đến") {
    const transition = await prisma.$transaction(async (tx) => {
      const current = await tx.appointment.findFirst({
        where: this.getActorScopedAppointmentWhere(id, actor),
        select: { status: true, appointmentDate: true, startTime: true },
      });
      if (current?.status === "CHECKED_IN" || current?.status === "IN_PROGRESS") {
        throw new AppError("Người khám đã được tiếp nhận nên không ghi là không đến. Nếu không khám nữa, hãy hủy lịch và ghi lý do.", 409, "APPOINTMENT_ALREADY_ARRIVED");
      }
      if (current?.status === "CONFIRMED" && this.getAppointmentStartAt(current.appointmentDate, current.startTime) > new Date()) {
        throw new AppError("Chưa tới giờ hẹn nên chưa thể ghi là không đến.", 409, "APPOINTMENT_NOT_STARTED");
      }
      await this.claimAppointmentTransition(tx, {
        id,
        actor,
        expectedStatuses: ["CONFIRMED"],
        nextStatus: "NO_SHOW",
      });

      await this.releaseAppointmentSlot(tx, id);
      await this.cancelAppointmentReminders(tx, id);

      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: "NO_SHOW",
        actor,
        note,
      });
      const notification = await this.createAppointmentNoShowNotification(
        tx,
        id,
      );
      const appointment = await this.getTransitionResult(tx, id);
      return { appointment, notificationId: notification.id };
    });

    return transition.appointment;
  }

  // Lịch CONFIRMED chưa check-in sau giờ hẹn + noShowGraceMinutes thì tự chuyển NO_SHOW.
  // Mặc định 0 = tắt. Mỗi lịch dùng cùng đường chuyển trạng thái như thao tác tay nên
  // an toàn khi chạy song song với lễ tân.
}
