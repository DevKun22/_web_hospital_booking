import { Prisma } from "../../generated/prisma/client.js";
import AuditLogService from "./auditLog.service.js";
import type { TimeSlotStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import {
  buildTimeSlots,
  getUtcDayOfWeek,
  isSlotStartInPastVietnamTime,
  parseDateOnly,
} from "../utils/time.js";
import type { Actor } from "../types/actor.js";
import { logger } from "../observability/logger.js";
import { MAX_AVAILABLE_DATE_RANGE_DAYS, summarizeAvailableDates } from "../utils/availableDates.js";
import { loadViewerPermissions } from "./dataVisibility.js";
import { nextSeatOf } from "./appointment/slotSeats.js";
import BookingWindowService from "./bookingWindow.service.js";
import { isOpenForBooking } from "../utils/bookingWindow.js";


const doctorTimeSlotSelect = {
  id: true,
  date: true,
  startTime: true,
  endTime: true,
  status: true,
  capacity: true,
  bookedCount: true,
  lockReason: true,
  createdAt: true,
  updatedAt: true,
  appointments: {
    orderBy: [{ startTime: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      bookingCode: true,
      status: true,
      patientName: true,
      queueNumber: true,
      startTime: true,
    },
  },
  doctor: {
    select: {
      id: true,
      userId: true,
      title: true,
      specialization: true,
      user: {
        select: {
          fullName: true,
          avatar: true,
        },
      },
      department: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  },
} satisfies Prisma.DoctorTimeSlotSelect;

// Lock/unlock only needs to confirm the new state. Avoid loading doctor and
// appointment relations again after the mutation.
const doctorTimeSlotMutationSelect = {
  id: true,
  doctorId: true,
  date: true,
  startTime: true,
  endTime: true,
  status: true,
  capacity: true,
  bookedCount: true,
  lockReason: true,
  updatedAt: true,
} satisfies Prisma.DoctorTimeSlotSelect;

// Khóa chỉ ngừng nhận thêm người nên khung đã có vài người vẫn khóa được; xóa hoặc hủy khung thì phải chưa có ai.
const openSlot = (id: string) => ({ id, status: { not: "BOOKED" as const } });
const emptySlot = (id: string) => ({ ...openSlot(id), bookedCount: 0, appointments: { none: {} } });
const slotJustTaken = () => new AppError("Khung giờ vừa có người đặt hoặc đã đổi ở nơi khác. Vui lòng tải lại.", 409, "SLOT_STATE_CONFLICT");

class DoctorTimeSlotService {
  async list(
    query: {
      doctorId?: string;
      date?: string;
      status?: TimeSlotStatus;
      page?: number;
      limit?: number;
    },
    actor: Actor,
  ) {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 30, 1), 200);
    const skip = (page - 1) * limit;

    const where: Prisma.DoctorTimeSlotWhereInput = {
      doctorId: query.doctorId,
      date: query.date ? parseDateOnly(query.date) : undefined,
      status: query.status,
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const [items, total] = await prisma.$transaction([
      prisma.doctorTimeSlot.findMany({
        where,
        select: doctorTimeSlotSelect,
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        skip,
        take: limit,
      }),
      prisma.doctorTimeSlot.count({ where }),
    ]);

    // Tên người khám trong khung giờ chỉ dành cho người được xem lịch hẹn.
    const seesPatient = (await loadViewerPermissions(actor.role)).has("appointment.view");
    return {
      items: items.map((slot) => ({
        ...slot,
        appointments: slot.appointments.map((item) => ({ ...item, patientName: seesPatient ? item.patientName : null })),
        isPast: isSlotStartInPastVietnamTime(slot.date, slot.startTime),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Số chỗ còn đặt được trong ngày của chính bác sĩ, không tính giờ đã qua. */
  async countFree(date: string, actor: Actor) {
    const slots = await prisma.doctorTimeSlot.findMany({
      where: { date: parseDateOnly(date), status: "AVAILABLE", ...(actor.role === "DOCTOR" ? { doctor: { userId: actor.userId } } : {}) },
      select: { date: true, startTime: true, capacity: true, bookedCount: true },
    });
    return slots
      .filter((slot) => !isSlotStartInPastVietnamTime(slot.date, slot.startTime))
      .reduce((total, slot) => total + slot.capacity - slot.bookedCount, 0);
  }

  async getById(id: string, actor: Actor) {
    const where: Prisma.DoctorTimeSlotWhereInput = {
      id,
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const slot = await prisma.doctorTimeSlot.findFirst({
      where,
      select: doctorTimeSlotSelect,
    });

    if (!slot) {
      throw new AppError("Không tìm thấy slot", 404);
    }

    return slot;
  }

  async generate(input: { doctorId: string; date: string }) {
    const date = parseDateOnly(input.date);

    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: input.doctorId },
      select: {
        id: true,
        isAvailable: true,
        user: { select: { isActive: true } },
        department: { select: { isActive: true } },
      },
    });

    if (!doctor) {
      throw new AppError("Không tìm thấy bác sĩ", 404);
    }

    if (
      !doctor.isAvailable ||
      !doctor.user.isActive ||
      !doctor.department.isActive
    ) {
      throw new AppError("Bác sĩ không sẵn sàng nhận lịch", 409);
    }

    const schedules = await prisma.doctorSchedule.findMany({
      where: {
        doctorId: input.doctorId,
        dayOfWeek: getUtcDayOfWeek(date),
        isActive: true,
      },
      orderBy: {
        startTime: "asc",
      },
    });

    if (!schedules.length) {
      throw new AppError("Bác sĩ chưa có lịch làm việc trong ngày này", 404);
    }

    const slotData = schedules.flatMap((schedule) =>
      buildTimeSlots(
        schedule.startTime,
        schedule.endTime,
        schedule.slotDuration,
      ).map((slot) => ({
        doctorId: input.doctorId,
        scheduleId: schedule.id,
        facilityId: schedule.facilityId,
        capacity: schedule.slotCapacity,
        date,
        startTime: slot.startTime,
        endTime: slot.endTime,
      })),
    );

    const created = await prisma.doctorTimeSlot.createMany({
      data: slotData,
      skipDuplicates: true,
    });

    const items = await prisma.doctorTimeSlot.findMany({
      where: {
        doctorId: input.doctorId,
        date,
      },
      select: doctorTimeSlotSelect,
      orderBy: {
        startTime: "asc",
      },
    });

    return {
      items,
      generatedCount: created.count,
      total: items.length,
    };
  }

  async updateStatus(
    id: string,
    status: TimeSlotStatus,
    lockReason?: string | null,
  ) {
    const slot = await this.getSlotForMutation(id);

    const mustBeEmpty = status === "CANCELLED";
    if (slot.status === "BOOKED" || (mustBeEmpty && slot.bookedCount > 0)) {
      throw new AppError("Không thể cập nhật slot đã được đặt", 409);
    }

    if (status === "BOOKED") {
      throw new AppError("Không thể đặt trạng thái BOOKED thủ công", 400);
    }

    return prisma.$transaction(async (tx) => {
      await this.changeStatus(tx, mustBeEmpty ? emptySlot(id) : openSlot(id), { status, lockReason: status === "LOCKED" ? lockReason || slot.lockReason : null });
      return tx.doctorTimeSlot.findUniqueOrThrow({ where: { id }, select: doctorTimeSlotSelect });
    });
  }

  async lock(id: string, lockReason: string, actor: Actor) {
    const startedAt = performance.now();
    const slot = await this.getSlotForMutation(id);
    const slotLookupMs = performance.now() - startedAt;
    this.assertDoctorCanManageSlot(slot, actor);

    if (slot.status === "BOOKED") {
      throw new AppError("Khung giờ đã đủ người đặt nên không cần khóa", 409);
    }
    if (isSlotStartInPastVietnamTime(slot.date, slot.startTime)) {
      throw new AppError("Khung giờ này đã qua, không cần khóa", 409, "SLOT_IN_PAST");
    }

    const mutationStartedAt = performance.now();
    const updated = await prisma.$transaction(async (tx) => {
      await this.changeStatus(tx, openSlot(id), { status: "LOCKED", lockReason });
      const locked = await tx.doctorTimeSlot.findUniqueOrThrow({ where: { id }, select: doctorTimeSlotMutationSelect });
      await AuditLogService.record(
        {
          actor,
          action: "SCHEDULE_SLOT_LOCKED",
          targetType: "DOCTOR",
          targetId: slot.doctorId,
          meta: { slotId: id, date: slot.date.toISOString(), startTime: slot.startTime, endTime: slot.endTime, note: lockReason },
        },
        tx,
      );
      return locked;
    });
    const mutationMs = performance.now() - mutationStartedAt;
    logger.info(
      `[SLOT_LOCK] slot=${id} lookup=${slotLookupMs.toFixed(1)}ms mutation=${mutationMs.toFixed(1)}ms total=${(performance.now() - startedAt).toFixed(1)}ms`,
    );
    return updated;
  }

  async unlock(id: string, actor: Actor) {
    const slot = await this.getSlotForMutation(id);
    this.assertDoctorCanManageSlot(slot, actor);

    if (slot.status === "BOOKED") {
      throw new AppError("Khung giờ đã đủ người đặt", 409);
    }

    return prisma.$transaction(async (tx) => {
      await this.changeStatus(tx, openSlot(id), { status: "AVAILABLE", lockReason: null });
      const unlocked = await tx.doctorTimeSlot.findUniqueOrThrow({ where: { id }, select: doctorTimeSlotMutationSelect });
      await AuditLogService.record(
        {
          actor,
          action: "SCHEDULE_SLOT_UNLOCKED",
          targetType: "DOCTOR",
          targetId: slot.doctorId,
          meta: { slotId: id, date: slot.date.toISOString(), startTime: slot.startTime, endTime: slot.endTime, note: "Mở khóa slot khám" },
        },
        tx,
      );
      return unlocked;
    });
  }
  async delete(id: string) {
    const slot = await this.getSlotForMutation(id);

    if (slot.status === "BOOKED" || slot.bookedCount > 0) {
      throw new AppError("Không thể xóa slot đã được đặt", 409);
    }

    const removed = await prisma.doctorTimeSlot.deleteMany({ where: emptySlot(id) });
    if (removed.count !== 1) throw slotJustTaken();

    return slot;
  }

  async getPublicAvailableSlots(doctorId: string, dateString: string) {
    const date = parseDateOnly(dateString);

    const slots = await prisma.doctorTimeSlot.findMany({
      where: {
        doctorId,
        date,
        status: "AVAILABLE",
        doctor: {
          isAvailable: true,
          user: {
            isActive: true,
          },
          department: {
            isActive: true,
          },
        },
      },
      select: {
        id: true,
        date: true,
        startTime: true,
        endTime: true,
        capacity: true,
        bookedCount: true,
        appointments: { select: { queueNumber: true } },
        // Cơ sở của khung giờ (null: cơ sở mặc định) để người khám biết khám ở đâu.
        facility: { select: { id: true, name: true, address: true } },
      },
      orderBy: {
        startTime: "asc",
      },
    });

    const window = await BookingWindowService.current();
    return slots
      .filter((slot) => isOpenForBooking(window, slot.date, slot.startTime))
      .map(({ appointments, bookedCount, ...slot }) => ({
        ...slot,
        remaining: slot.capacity - bookedCount,
        // Số thứ tự và giờ dự kiến nếu đặt ngay lúc này; số chính thức chốt khi giữ chỗ.
        nextSeat: slot.capacity > 1 ? nextSeatOf(slot, appointments.map((item) => item.queueNumber)) : null,
      }));
  }

  /** Các ngày còn khung giờ trống của bác sĩ trong khoảng [from, to], để lịch đặt khám đánh dấu ngày còn giờ. */
  async getPublicAvailableDates(doctorId: string, fromString: string, toString: string) {
    const from = parseDateOnly(fromString);
    const to = parseDateOnly(toString);
    if (to < from) throw new AppError("Khoảng ngày không hợp lệ", 400);
    if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_AVAILABLE_DATE_RANGE_DAYS) {
      throw new AppError(`Chỉ xem tối đa ${MAX_AVAILABLE_DATE_RANGE_DAYS} ngày một lần`, 400);
    }

    const slots = await prisma.doctorTimeSlot.findMany({
      where: {
        doctorId,
        date: { gte: from, lte: to },
        status: "AVAILABLE",
        doctor: { isAvailable: true, user: { isActive: true }, department: { isActive: true } },
      },
      select: { date: true, startTime: true },
    });

    const window = await BookingWindowService.current();
    return summarizeAvailableDates(slots, (date, startTime) => !isOpenForBooking(window, date, startTime));
  }

  private assertDoctorCanManageSlot(
    slot: { doctor: { userId: string }; date: Date; startTime: string },
    actor: Actor,
  ) {
    if (actor.role !== "DOCTOR") return;
    if (slot.doctor.userId !== actor.userId)
      throw new AppError("Bạn chỉ có thể thao tác slot của chính mình", 403);
    if (isSlotStartInPastVietnamTime(slot.date, slot.startTime)) {
      throw new AppError("Chỉ có thể thao tác slot chưa qua giờ khám", 409);
    }
  }

  /** Mọi thay đổi trạng thái khung giờ đi qua đây: điều kiện được xét ngay trong câu lệnh ghi. */
  private async changeStatus(tx: Prisma.TransactionClient, where: Prisma.DoctorTimeSlotWhereInput, data: { status: TimeSlotStatus; lockReason: string | null }) {
    const changed = await tx.doctorTimeSlot.updateMany({ where, data });
    if (changed.count !== 1) throw slotJustTaken();
  }

  private async getSlotForMutation(id: string) {
    const slot = await prisma.doctorTimeSlot.findUnique({
      where: { id },
      select: {
        id: true,
        doctorId: true,
        status: true,
        lockReason: true,
        date: true,
        startTime: true,
        endTime: true,
        bookedCount: true,
        doctor: { select: { userId: true } },
      },
    });

    if (!slot) {
      throw new AppError("Không tìm thấy slot", 404);
    }

    return slot;
  }
}

export default new DoctorTimeSlotService();
