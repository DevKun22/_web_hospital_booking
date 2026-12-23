import { randomUUID } from "node:crypto";
import type { Role } from "../../generated/prisma/enums.js";
import type { NotificationType } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { logger } from "../observability/logger.js";

type StaffEventInput = {
  type: NotificationType;
  title: string;
  body: string;
  entityType: string;
  entityId: string;
  // Phần định danh sự kiện, dùng cho khóa chống trùng (mỗi người nhận một bản ghi).
  eventKey: string;
  excludeUserId?: string | null;
};

const dateText = (value: Date) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC" }).format(value);

/**
 * Thông báo nội bộ cho nhân sự: bản ghi hộp thư, và đẩy ra thiết bị cho phiên đăng nhập trên app (hiện chỉ bác sĩ) có
 * token push. Luôn "best effort": lỗi ở đây không được làm hỏng nghiệp vụ chính.
 */
class StaffNotificationService {
  private async deliver(userIds: string[], input: StaffEventInput) {
    const recipients = [...new Set(userIds)].filter(
      (id) => id && id !== input.excludeUserId,
    );
    if (recipients.length === 0) return 0;
    const now = new Date();
    const dedupeKeyOf = (userId: string) => `staff:${input.eventKey}:${userId}`;
    const result = await prisma.notification.createMany({
      data: recipients.map((userId) => ({
        id: randomUUID(),
        userId,
        type: input.type,
        title: input.title,
        body: input.body,
        entityType: input.entityType,
        entityId: input.entityId,
        // Đánh dấu thông báo nội bộ: app người khám bỏ qua push này, app bác sĩ mới xử lý.
        payload: { audience: "staff" },
        scheduledAt: now,
        publishedAt: now,
        dedupeKey: dedupeKeyOf(userId),
      })),
      skipDuplicates: true,
    });
    if (result.count > 0) await this.queuePush(recipients.map(dedupeKeyOf), now);
    return result.count;
  }

  /**
   * Tạo dòng chuyển phát push cho các phiên đăng nhập trên app còn hạn và có token. Phiên web không có token nên không bị
   * đụng tới. Lỗi ở bước này không làm mất thông báo hộp thư (đã tạo xong), chỉ ghi nhật ký.
   */
  private async queuePush(dedupeKeys: string[], now: Date) {
    try {
      const notifications = await prisma.notification.findMany({
        where: { dedupeKey: { in: dedupeKeys }, deliveries: { none: {} } },
        select: { id: true, userId: true },
      });
      if (notifications.length === 0) return;
      const sessions = await prisma.authSession.findMany({
        where: {
          userId: { in: notifications.map((item) => item.userId) },
          kind: "DASHBOARD",
          revokedAt: null,
          expiresAt: { gt: now },
          pushToken: { not: null },
          pushDisabledAt: null,
        },
        select: { id: true, userId: true },
      });
      const data = notifications.flatMap((notification) =>
        sessions
          .filter((session) => session.userId === notification.userId)
          .map((session) => ({ notificationId: notification.id, sessionId: session.id })),
      );
      if (data.length > 0) await prisma.notificationDelivery.createMany({ data, skipDuplicates: true });
    } catch (error) {
      logger.error("[STAFF_NOTIFICATION] queuePush failed:", error);
    }
  }

  async notifyUsers(userIds: string[], input: StaffEventInput) {
    try {
      return await this.deliver(userIds, input);
    } catch (error) {
      logger.error("[STAFF_NOTIFICATION] notifyUsers failed:", error);
      return 0;
    }
  }

  async notifyRoles(roles: Role[], input: StaffEventInput) {
    try {
      const users = await prisma.user.findMany({
        where: { role: { in: roles }, isActive: true },
        select: { id: true },
      });
      return await this.deliver(
        users.map((user) => user.id),
        input,
      );
    } catch (error) {
      logger.error("[STAFF_NOTIFICATION] notifyRoles failed:", error);
      return 0;
    }
  }

  /** Lịch hẹn thay đổi: báo bác sĩ phụ trách, và (nếu cần) lễ tân. */
  async notifyAppointmentEvent(
    appointmentId: string,
    event: "CREATED" | "CONFIRMED" | "CANCELLED" | "RESCHEDULED" | "CHECKED_IN" | "COMPLETED",
    options: { actorId?: string | null; includeReception?: boolean; includeDoctor?: boolean } = {},
  ) {
    try {
      const appointment = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        select: {
          id: true,
          bookingCode: true,
          patientName: true,
          appointmentDate: true,
          startTime: true,
          doctor: { select: { userId: true } },
        },
      });
      if (!appointment) return;

      const when = `${dateText(appointment.appointmentDate)} lúc ${appointment.startTime}`;
      const label = `${appointment.bookingCode} (${appointment.patientName})`;
      const content: Record<typeof event, { type: NotificationType; title: string; body: string }> = {
        CREATED: {
          type: "APPOINTMENT_CREATED",
          title: "Có lịch hẹn mới",
          body: `Lịch ${label} vừa được đặt cho ${when}.`,
        },
        CONFIRMED: {
          type: "APPOINTMENT_CONFIRMED",
          title: "Lịch hẹn đã được xác nhận",
          body: `Lịch ${label} đã được xác nhận cho ${when}.`,
        },
        CANCELLED: {
          type: "APPOINTMENT_CANCELLED",
          title: "Lịch hẹn đã bị hủy",
          body: `Lịch ${label} dự kiến ${when} đã bị hủy.`,
        },
        RESCHEDULED: {
          type: "APPOINTMENT_RESCHEDULED",
          title: "Lịch hẹn đã được đổi",
          body: `Lịch ${label} được đổi sang ${when}.`,
        },
        COMPLETED: {
          type: "APPOINTMENT_COMPLETED",
          title: "Lịch đã khám xong, hóa đơn chờ thu",
          body: `Lịch ${label} đã hoàn thành khám, hóa đơn đã được tạo tự động. Vào Hóa đơn để kiểm tra và thu tiền.`,
        },
        CHECKED_IN: {
          type: "APPOINTMENT_CHECKED_IN",
          title: "Người khám đã đến",
          body: `Người khám ${label} đã được tiếp nhận, sẵn sàng cho buổi khám lúc ${appointment.startTime}.`,
        },
      };
      const base = {
        ...content[event],
        entityType: "APPOINTMENT",
        entityId: appointment.id,
        excludeUserId: options.actorId,
      };

      if (options.includeDoctor !== false && appointment.doctor?.userId) {
        await this.notifyUsers([appointment.doctor?.userId], {
          ...base,
          eventKey: `appointment:${appointment.id}:${event}:doctor`,
        });
      }
      if (options.includeReception) {
        await this.notifyRoles(["STAFF"], {
          ...base,
          eventKey: `appointment:${appointment.id}:${event}:reception`,
        });
      }
    } catch (error) {
      logger.error("[STAFF_NOTIFICATION] appointment event failed:", error);
    }
  }
}

export default new StaffNotificationService();
