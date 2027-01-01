import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { runInBackground } from "../utils/backgroundWork.js";
import { getVietnamToday, hasTimeOverlap, validateTimeRange } from "../utils/time.js";
import FacilityService from "./facility.service.js";
import { assertSeatMinutes } from "./appointment/slotSeats.js";
import SlotPlannerService from "./slotPlanner.service.js";
import type { Actor } from "../types/actor.js";


type CreateDoctorScheduleInput = {
  doctorId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDuration?: number;
  slotCapacity?: number;
  isActive?: boolean;
  facilityId?: string | null;
};

type UpdateDoctorScheduleInput = {
  dayOfWeek?: number;
  startTime?: string;
  endTime?: string;
  slotDuration?: number;
  slotCapacity?: number;
  isActive?: boolean;
  facilityId?: string | null;
};

const doctorScheduleSelect = {
  id: true,
  dayOfWeek: true,
  startTime: true,
  endTime: true,
  slotDuration: true,
  slotCapacity: true,
  isActive: true,
  facilityId: true,
  facility: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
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
} satisfies Prisma.DoctorScheduleSelect;

class DoctorScheduleService {
  async list(
    query: {
      doctorId?: string;
      dayOfWeek?: number;
      isActive?: boolean;
      page?: number;
      limit?: number;
    },
    actor: Actor,
  ) {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.DoctorScheduleWhereInput = {
      doctorId: query.doctorId,
      dayOfWeek: query.dayOfWeek,
      isActive: query.isActive,
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const [items, total] = await prisma.$transaction([
      prisma.doctorSchedule.findMany({
        where,
        select: doctorScheduleSelect,
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        skip,
        take: limit,
      }),
      prisma.doctorSchedule.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getById(id: string, actor: Actor) {
    const where: Prisma.DoctorScheduleWhereInput = {
      id,
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const schedule = await prisma.doctorSchedule.findFirst({
      where,
      select: doctorScheduleSelect,
    });

    if (!schedule) {
      throw new AppError("Không tìm thấy lịch làm việc", 404);
    }

    return schedule;
  }

  async create(input: CreateDoctorScheduleInput) {
    validateTimeRange(input.startTime, input.endTime);
    assertSeatMinutes(input.slotDuration ?? 30, input.slotCapacity ?? 1);
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: input.doctorId },
      select: { id: true },
    });

    if (!doctor) {
      throw new AppError("Không tìm thấy bác sĩ", 404);
    }

    const facilityId = await FacilityService.resolveId(input.facilityId);
    const { created, generated } = await SlotPlannerService.withDoctorLock(input.doctorId, async (tx) => {
      if (input.isActive !== false) await this.ensureNoOverlap(input, tx);
      const created = await tx.doctorSchedule.create({
        data: {
          doctorId: input.doctorId,
          dayOfWeek: input.dayOfWeek,
          startTime: input.startTime,
          endTime: input.endTime,
          slotDuration: input.slotDuration ?? 30,
          slotCapacity: input.slotCapacity ?? 1,
          isActive: input.isActive ?? true,
          facilityId,
        },
        select: doctorScheduleSelect,
      });
      // Ca mới có hiệu lực ngay: sinh khung giờ cho các ngày tới để người khám đặt được.
      return { created, generated: created.isActive ? await SlotPlannerService.refreshDoctor(input.doctorId, tx) : null };
    });
    return { ...created, impact: { generatedSlots: generated?.generatedCount ?? 0, removedSlots: 0, affected: [] } };
  }

  async update(id: string, input: UpdateDoctorScheduleInput) {
    const { doctorId } = await this.ownerOf(id);
    // Đổi cơ sở: phải là cơ sở đang hoạt động; null nghĩa là về cơ sở mặc định.
    const nextFacilityId = input.facilityId === undefined ? undefined : await FacilityService.resolveId(input.facilityId);

    const { updated, released, generated } = await SlotPlannerService.withDoctorLock(doctorId, async (tx) => {
      const current = await tx.doctorSchedule.findUnique({ where: { id } });
      if (!current) throw new AppError("Không tìm thấy lịch làm việc", 404);
      const next = {
        doctorId,
        dayOfWeek: input.dayOfWeek ?? current.dayOfWeek,
        startTime: input.startTime ?? current.startTime,
        endTime: input.endTime ?? current.endTime,
        isActive: input.isActive ?? current.isActive,
      };
      validateTimeRange(next.startTime, next.endTime);
      assertSeatMinutes(input.slotDuration ?? current.slotDuration, input.slotCapacity ?? current.slotCapacity);
      if (next.isActive) await this.ensureNoOverlap({ ...next, excludeId: id }, tx);

      const structural =
        next.dayOfWeek !== current.dayOfWeek ||
        next.startTime !== current.startTime ||
        next.endTime !== current.endTime ||
        next.isActive !== current.isActive ||
        (input.slotDuration !== undefined && input.slotDuration !== current.slotDuration) ||
        (input.slotCapacity !== undefined && input.slotCapacity !== current.slotCapacity);
      const released = structural ? await SlotPlannerService.releaseSchedule(id, tx) : { removedSlots: 0, affected: [] };
      const updated = await tx.doctorSchedule.update({
        where: { id },
        data: { ...input, facilityId: nextFacilityId },
        select: doctorScheduleSelect,
      });
      if (nextFacilityId !== undefined && nextFacilityId !== current.facilityId) {
        // Khung giờ trống sắp tới đi theo cơ sở mới; khung giờ đã có người đặt hoặc bị khóa giữ nguyên để lịch hẹn không đổi nơi khám.
        await tx.doctorTimeSlot.updateMany({
          where: { scheduleId: id, status: "AVAILABLE", date: { gte: getVietnamToday() } },
          data: { facilityId: nextFacilityId },
        });
      }
      return { updated, released, generated: structural && updated.isActive ? await SlotPlannerService.refreshDoctor(doctorId, tx) : null };
    });
    runInBackground("schedule notice", () => SlotPlannerService.notifyAffected(doctorId, released.affected, "đổi lịch làm việc theo tuần"));
    return { ...updated, impact: { generatedSlots: generated?.generatedCount ?? 0, ...released } };
  }

  async delete(id: string) {
    const { doctorId } = await this.ownerOf(id);
    const { schedule, released } = await SlotPlannerService.withDoctorLock(doctorId, async (tx) => {
      const schedule = await tx.doctorSchedule.findUnique({ where: { id }, select: doctorScheduleSelect });
      if (!schedule) throw new AppError("Không tìm thấy lịch làm việc", 404);
      const released = await SlotPlannerService.releaseSchedule(id, tx);
      await tx.doctorSchedule.delete({ where: { id } });
      return { schedule, released };
    });
    runInBackground("schedule notice", () => SlotPlannerService.notifyAffected(doctorId, released.affected, "xóa lịch làm việc theo tuần"));

    return { ...schedule, impact: { generatedSlots: 0, ...released } };
  }

  private async ownerOf(id: string) {
    const schedule = await prisma.doctorSchedule.findUnique({ where: { id }, select: { doctorId: true } });
    if (!schedule) throw new AppError("Không tìm thấy lịch làm việc", 404);
    return schedule;
  }

  private async ensureNoOverlap(input: {
    doctorId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    excludeId?: string;
  }, tx: Prisma.TransactionClient) {
    const schedules = await tx.doctorSchedule.findMany({
      where: {
        doctorId: input.doctorId,
        dayOfWeek: input.dayOfWeek,
        isActive: true,
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
      },
      select: {
        startTime: true,
        endTime: true,
      },
    });

    const hasOverlap = schedules.some((schedule) =>
      hasTimeOverlap(
        input.startTime,
        input.endTime,
        schedule.startTime,
        schedule.endTime,
      ),
    );

    if (hasOverlap) {
      throw new AppError("Lịch làm việc bị trùng thời gian", 409);
    }
  }
}

export default new DoctorScheduleService();
