import { randomUUID } from "node:crypto";
import AuditLogService from "./auditLog.service.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { runInBackground } from "../utils/backgroundWork.js";
import {
  buildTimeSlots,
  getUtcDayOfWeek,
  getVietnamToday,
  isSlotStartInPastVietnamTime,
  parseDateOnly,
  toDateOnly,
} from "../utils/time.js";
import StaffNotificationService from "./staffNotification.service.js";
import type { Actor } from "../types/actor.js";
import { logger } from "../observability/logger.js";
import PolicyService from "./policy.service.js";

// Giới hạn một lần sinh hoặc đóng/mở theo khoảng ngày.
const MAX_RANGE_DAYS = 62;
const ROLLING_THROTTLE_MS = 30 * 60 * 1000;


const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  aStart < bEnd && bStart < aEnd;

type AffectedAppointment = {
  appointmentId: string;
  bookingCode: string;
  patientName: string;
  date: string;
  startTime: string;
};

class SlotPlannerService {
  private lastRollingRunAt = 0;

  private assertRange(from: Date, to: Date) {
    if (to < from) {
      throw new AppError("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu", 400, "INVALID_DATE_RANGE");
    }
    const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
    if (days > MAX_RANGE_DAYS) {
      throw new AppError(`Chỉ thao tác tối đa ${MAX_RANGE_DAYS} ngày một lần`, 400, "DATE_RANGE_TOO_LONG");
    }
    return days;
  }

  private async doctorReady(doctorId: string) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      select: {
        isAvailable: true,
        user: { select: { isActive: true, fullName: true } },
        department: { select: { isActive: true } },
      },
    });
    if (!doctor) throw new AppError("Không tìm thấy bác sĩ", 404);
    return {
      ready: doctor.isAvailable && doctor.user.isActive && doctor.department.isActive,
      name: doctor.user.fullName,
    };
  }

  /**
   * Chạy một thay đổi ca làm việc hoặc khung giờ của bác sĩ trong một giao dịch, lần lượt từng thay đổi một: gỡ giờ cũ,
   * đổi ca và sinh giờ mới cùng thành công hoặc cùng không có gì. Khóa này không cản người khám đặt lịch.
   */
  async withDoctorLock<T>(doctorId: string, work: (tx: Prisma.TransactionClient) => Promise<T>, client?: Prisma.TransactionClient): Promise<T> {
    const run = async (tx: Prisma.TransactionClient) => {
      await tx.$queryRaw`SELECT "id" FROM "DoctorProfile" WHERE "id" = ${doctorId} FOR NO KEY UPDATE`;
      return work(tx);
    };
    return client ? run(client) : prisma.$transaction(run, { timeout: 20_000 });
  }

  /**
   * Sinh khung giờ cho một bác sĩ trong khoảng ngày từ các ca mẫu đang bật. Không sinh cho ngày đã qua,
   * không sinh khung giờ đã qua giờ trong hôm nay, không đè lên khung giờ hiện có (kể cả khung giờ
   * còn giữ lại vì đã có người đặt).
   */
  async generateRange(doctorId: string, fromInput: Date, toInput: Date, client?: Prisma.TransactionClient) {
    const today = getVietnamToday();
    const from = fromInput < today ? today : fromInput;
    if (toInput < from) return { generatedCount: 0, days: 0 };
    const days = this.assertRange(from, toInput);
    return this.withDoctorLock(doctorId, (tx) => this.fillRange(tx, doctorId, from, toInput, days), client);
  }

  private async fillRange(tx: Prisma.TransactionClient, doctorId: string, from: Date, toInput: Date, days: number) {
    const schedules = await tx.doctorSchedule.findMany({
      where: { doctorId, isActive: true },
      orderBy: { startTime: "asc" },
    });
    if (!schedules.length) return { generatedCount: 0, days };

    const existing = await tx.doctorTimeSlot.findMany({
      where: { doctorId, date: { gte: from, lte: toInput } },
      select: { date: true, startTime: true, endTime: true },
    });
    const existingByDate = new Map<string, { startTime: string; endTime: string }[]>();
    for (const slot of existing) {
      const key = toDateOnly(slot.date);
      existingByDate.set(key, [...(existingByDate.get(key) ?? []), slot]);
    }

    const data: {
      doctorId: string;
      scheduleId: string;
      facilityId: string | null;
      date: Date;
      startTime: string;
      endTime: string;
      capacity: number;
    }[] = [];
    for (let index = 0; index < days; index += 1) {
      const date = addDays(from, index);
      const taken = existingByDate.get(toDateOnly(date)) ?? [];
      for (const schedule of schedules.filter((item) => item.dayOfWeek === getUtcDayOfWeek(date))) {
        for (const slot of buildTimeSlots(schedule.startTime, schedule.endTime, schedule.slotDuration)) {
          if (isSlotStartInPastVietnamTime(date, slot.startTime)) continue;
          // Khung giờ đã có thì bỏ qua ngay tại đây: bản cũ vẫn gửi mọi khung giờ của cả cửa sổ cho createMany rồi để
          // ON CONFLICT loại, nên mỗi lượt định kỳ ghi hàng trăm dòng thừa cho mỗi bác sĩ. Lệch giờ mà chồng lấn thì cũng bỏ qua.
          const clash = taken.some(
            (item) =>
              item.startTime === slot.startTime ||
              overlaps(slot.startTime, slot.endTime, item.startTime, item.endTime),
          );
          if (clash) continue;
          data.push({ doctorId, scheduleId: schedule.id, facilityId: schedule.facilityId, date, startTime: slot.startTime, endTime: slot.endTime, capacity: schedule.slotCapacity });
        }
      }
    }
    if (!data.length) return { generatedCount: 0, days };
    const created = await tx.doctorTimeSlot.createMany({ data, skipDuplicates: true });
    return { generatedCount: created.count, days };
  }

  /** Giữ cửa sổ khung giờ luôn đầy cho mọi bác sĩ đang nhận lịch; chạy định kỳ, an toàn khi gọi lặp. */
  async generateRollingWindow(options: { force?: boolean } = {}) {
    const now = Date.now();
    if (!options.force && now - this.lastRollingRunAt < ROLLING_THROTTLE_MS) {
      return { skipped: true, doctors: 0, generatedCount: 0 };
    }
    this.lastRollingRunAt = now;
    const doctors = await prisma.doctorProfile.findMany({
      where: {
        isAvailable: true,
        user: { isActive: true },
        department: { isActive: true },
        schedules: { some: { isActive: true } },
      },
      select: { id: true },
    });
    const today = getVietnamToday();
    const { bookingOpenDays } = await PolicyService.get();
    let generatedCount = 0;
    for (const doctor of doctors) {
      try {
        const result = await this.generateRange(doctor.id, today, addDays(today, bookingOpenDays - 1));
        generatedCount += result.generatedCount;
      } catch (error) {
        logger.error(`[SLOT_PLANNER] doctor=${doctor.id} failed:`, error);
      }
    }
    return { skipped: false, doctors: doctors.length, generatedCount };
  }

  /** Sinh cho khoảng ngày do người dùng chọn (nút "Sinh khung giờ"). */
  async generateForRange(input: { doctorId: string; from: string; to: string }) {
    const from = parseDateOnly(input.from);
    const to = parseDateOnly(input.to);
    this.assertRange(from, to);
    const doctor = await this.doctorReady(input.doctorId);
    if (!doctor.ready) throw new AppError("Bác sĩ không sẵn sàng nhận lịch", 409);
    const schedules = await prisma.doctorSchedule.count({ where: { doctorId: input.doctorId, isActive: true } });
    if (!schedules) throw new AppError("Bác sĩ chưa có lịch làm việc theo tuần", 404);
    return this.generateRange(input.doctorId, from, to);
  }

  /**
   * Gỡ các khung giờ tương lai còn trống thuộc ca mẫu (để người khám không đặt được giờ đã bỏ) và trả về
   * các lịch đã đặt đang nằm trong ca này. Lịch đã đặt KHÔNG bị hủy: nhân viên liên hệ người khám để đổi.
   */
  async releaseSchedule(scheduleId: string, tx: Prisma.TransactionClient): Promise<{ removedSlots: number; affected: AffectedAppointment[] }> {
    const upcoming = { scheduleId, date: { gte: getVietnamToday() } };
    const removed = await tx.doctorTimeSlot.deleteMany({ where: { ...upcoming, status: { not: "BOOKED" }, appointments: { none: {} } } });
    // Khung đã có người đặt thì giữ lại cho họ nhưng ngừng nhận thêm: giờ này không còn trong lịch làm việc mới.
    await tx.doctorTimeSlot.updateMany({ where: { ...upcoming, status: "AVAILABLE" }, data: { status: "LOCKED", lockReason: "Đã đổi lịch làm việc" } });
    // Đọc sau khi gỡ để lịch vừa được đặt cũng có trong danh sách cần báo.
    return { removedSlots: removed.count, affected: await this.bookedIn(tx, upcoming) };
  }

  private async bookedIn(tx: Prisma.TransactionClient, where: Prisma.DoctorTimeSlotWhereInput): Promise<AffectedAppointment[]> {
    const booked = await tx.appointment.findMany({
      where: { timeSlot: { is: where } },
      select: { id: true, bookingCode: true, patientName: true, appointmentDate: true, startTime: true },
      orderBy: [{ appointmentDate: "asc" }, { startTime: "asc" }],
    });
    return booked.map((item) => ({
      appointmentId: item.id,
      bookingCode: item.bookingCode,
      patientName: item.patientName,
      date: toDateOnly(item.appointmentDate),
      startTime: item.startTime,
    }));
  }

  /** Báo nhân viên, quản trị (và bác sĩ nếu người thao tác không phải bác sĩ) khi có lịch đã đặt bị ảnh hưởng. */
  async notifyAffected(
    doctorId: string,
    affected: AffectedAppointment[],
    cause: string,
    actor?: Actor | null,
  ) {
    if (!affected.length) return;
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      select: { userId: true, user: { select: { fullName: true } } },
    });
    const key = randomUUID();
    const input = {
      type: "APPOINTMENT_RESCHEDULED" as const,
      title: "Có lịch hẹn cần xử lý do đổi lịch làm việc",
      body: `${doctor?.user.fullName ?? "Bác sĩ"}: ${affected.length} lịch đã đặt bị ảnh hưởng (${cause}). Liên hệ người khám để đổi lịch, ví dụ ${affected[0].bookingCode} ngày ${affected[0].date} lúc ${affected[0].startTime}.`,
      entityType: "APPOINTMENT",
      entityId: affected[0].appointmentId,
      excludeUserId: actor?.userId,
    };
    await StaffNotificationService.notifyRoles(["STAFF", "ADMIN"], { ...input, eventKey: `slot-impact:${key}:staff` });
    if (doctor && actor?.role !== "DOCTOR") {
      await StaffNotificationService.notifyUsers([doctor.userId], { ...input, eventKey: `slot-impact:${key}:doctor` });
    }
  }

  /** Sau khi tạo/sửa ca mẫu: sinh lại cửa sổ khung giờ cho bác sĩ đó. */
  async refreshDoctor(doctorId: string, client?: Prisma.TransactionClient) {
    const today = getVietnamToday();
    const { bookingOpenDays } = await PolicyService.get();
    return this.generateRange(doctorId, today, addDays(today, bookingOpenDays - 1), client);
  }

  private assertDoctorScope(doctorUserId: string, actor: Actor) {
    if (actor.role === "DOCTOR" && doctorUserId !== actor.userId) {
      throw new AppError("Bạn chỉ có thể thao tác lịch của chính mình", 403);
    }
  }

  /** Bác sĩ thao tác trên lịch của chính mình nên không phải gửi mã; quản trị và lễ tân phải chọn bác sĩ. */
  private async targetDoctor(doctorId: string | undefined, actor: Actor) {
    if (!doctorId && actor.role !== "DOCTOR") throw new AppError("Vui lòng chọn bác sĩ", 400);
    const doctor = await prisma.doctorProfile.findUnique({
      where: doctorId ? { id: doctorId } : { userId: actor.userId },
      select: { id: true, userId: true },
    });
    if (!doctor) throw new AppError("Không tìm thấy bác sĩ", 404);
    this.assertDoctorScope(doctor.userId, actor);
    return doctor.id;
  }

  /** Bác sĩ nghỉ (phép, họp, việc đột xuất) trong một khoảng ngày: khóa các khung giờ còn chỗ, báo lịch đã đặt. */
  async closeRange(
    request: { doctorId?: string; from: string; to: string; reason: string },
    actor: Actor,
  ) {
    const input = { ...request, doctorId: await this.targetDoctor(request.doctorId, actor) };
    const today = getVietnamToday();
    const from = parseDateOnly(input.from);
    const to = parseDateOnly(input.to);
    if (from < today) throw new AppError("Chỉ đóng lịch từ hôm nay trở đi", 409, "RANGE_IN_PAST");
    this.assertRange(from, to);
    const reason = input.reason.trim();
    if (!reason) throw new AppError("Vui lòng nhập lý do nghỉ", 400);

    const { locked, affected } = await this.withDoctorLock(input.doctorId, async (tx) => {
      // Sinh trước để các ngày chưa có khung giờ cũng được khóa, tránh tự mở lại khi sinh sau này.
      await this.generateRange(input.doctorId, from, to, tx);
      const range = { doctorId: input.doctorId, date: { gte: from, lte: to } };
      const locked = await tx.doctorTimeSlot.updateMany({
        where: { ...range, status: "AVAILABLE" },
        data: { status: "LOCKED", lockReason: reason },
      });
      await AuditLogService.record(
        {
          actor,
          action: "SCHEDULE_SLOT_LOCKED",
          targetType: "DOCTOR",
          targetId: input.doctorId,
          meta: { from: input.from, to: input.to, lockedSlots: locked.count, note: `Nghỉ ${input.from} đến ${input.to}: ${reason}` },
        },
        tx,
      );
      return { locked, affected: await this.bookedIn(tx, range) };
    });
    runInBackground("schedule notice", () => this.notifyAffected(input.doctorId, affected, `nghỉ ${input.from} đến ${input.to}`, actor));
    return { lockedSlots: locked.count, affected };
  }

  /** Mở lại các khung giờ đã khóa trong khoảng ngày (khung đã đủ người không bị khóa nên không đổi). */
  async reopenRange(request: { doctorId?: string; from: string; to: string }, actor: Actor) {
    const input = { ...request, doctorId: await this.targetDoctor(request.doctorId, actor) };
    const today = getVietnamToday();
    const from = parseDateOnly(input.from);
    const to = parseDateOnly(input.to);
    if (to < today) throw new AppError("Khoảng ngày đã qua", 409, "RANGE_IN_PAST");
    this.assertRange(from, to);
    const reopened = await prisma.doctorTimeSlot.updateMany({
      where: {
        doctorId: input.doctorId,
        date: { gte: from < today ? today : from, lte: to },
        status: "LOCKED",
      },
      data: { status: "AVAILABLE", lockReason: null },
    });
    await AuditLogService.record({
      actor,
      action: "SCHEDULE_SLOT_UNLOCKED",
      targetType: "DOCTOR",
      targetId: input.doctorId,
      meta: { from: input.from, to: input.to, reopenedSlots: reopened.count, note: `Mở lại ${input.from} đến ${input.to}` },
    });
    return { reopenedSlots: reopened.count };
  }
}

export default new SlotPlannerService();
