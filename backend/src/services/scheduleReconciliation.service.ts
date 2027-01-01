import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { Prisma } from "../../generated/prisma/client.js";
import {
  getReconciliationConcurrency,
  getSlotReconciliationBatchSize,
} from "../config/environment.js";
import { prisma } from "../config/prisma.js";
import { mapWithConcurrency } from "../utils/concurrency.js";

const RELEASED_APPOINTMENT_STATUSES = new Set<AppointmentStatus>([
  "RESCHEDULED",
  "CANCELLED_BY_PATIENT",
  "CANCELLED_BY_DOCTOR",
  "CANCELLED_BY_ADMIN",
  "NO_SHOW",
]);

type FindingType =
  | "ORPHAN_BOOKED_SLOT"
  | "LINKED_SLOT_NOT_BOOKED"
  | "TERMINAL_APPOINTMENT_STILL_LINKED"
  | "APPOINTMENT_SLOT_MISMATCH";

type ReconciliationFinding = {
  type: FindingType;
  slotId: string;
  appointmentId: string | null;
  repaired: boolean;
};

class ScheduleReconciliationService {
  async reconcile(options: { repair?: boolean; batchSize?: number } = {}) {
    const repair = options.repair ?? true;
    const batchSize = Math.min(
      Math.max(options.batchSize || getSlotReconciliationBatchSize(), 1),
      1_000,
    );
    // Việc nền chạy đều: tìm mọi loại sai lệch trong một lượt đọc, chi tiết từng loại xét ở dưới.
    const candidates = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT found."id" FROM (
        SELECT slot."id", slot."updatedAt"
        FROM "Appointment" AS appointment
        INNER JOIN "DoctorTimeSlot" AS slot ON slot."id" = appointment."timeSlotId"
        WHERE appointment."status"::text IN (${Prisma.join([...RELEASED_APPOINTMENT_STATUSES])})
          OR appointment."doctorId" IS DISTINCT FROM slot."doctorId"
          OR appointment."appointmentDate" IS DISTINCT FROM slot."date"
          OR appointment."startTime" < slot."startTime" OR appointment."startTime" >= slot."endTime"
          OR appointment."endTime" > slot."endTime" OR appointment."endTime" <= slot."startTime"
        UNION
        SELECT slot."id", slot."updatedAt"
        FROM "DoctorTimeSlot" AS slot
        LEFT JOIN (
          SELECT "timeSlotId", count(*)::int AS "count" FROM "Appointment" WHERE "timeSlotId" IS NOT NULL GROUP BY "timeSlotId"
        ) AS linked ON linked."timeSlotId" = slot."id"
        WHERE slot."bookedCount" <> COALESCE(linked."count", 0)
          OR (slot."status" = 'BOOKED') <> (COALESCE(linked."count", 0) >= slot."capacity")
      ) AS found
      ORDER BY found."updatedAt" ASC
      LIMIT ${batchSize}
    `);
    const slots = await prisma.doctorTimeSlot.findMany({
      where: { id: { in: candidates.map((candidate) => candidate.id) } },
      select: {
        id: true,
        doctorId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        capacity: true,
        bookedCount: true,
        appointments: {
          select: { id: true, doctorId: true, appointmentDate: true, startTime: true, endTime: true, status: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    const results = await mapWithConcurrency(
      slots,
      getReconciliationConcurrency(),
      async (slot): Promise<ReconciliationFinding[]> => {
        const finding = (type: FindingType, appointmentId: string | null, repaired: boolean) => ({ type, slotId: slot.id, appointmentId, repaired });

        // Lịch không khớp bác sĩ, ngày hoặc nằm ngoài khung giờ: chỉ báo, không tự sửa.
        const mismatched = slot.appointments.filter(
          (item) =>
            item.doctorId !== slot.doctorId ||
            item.appointmentDate.getTime() !== slot.date.getTime() ||
            item.startTime < slot.startTime ||
            item.startTime >= slot.endTime ||
            item.endTime > slot.endTime ||
            item.endTime <= slot.startTime,
        );
        if (mismatched.length) return mismatched.map((item) => finding("APPOINTMENT_SLOT_MISMATCH", item.id, false));

        const ended = slot.appointments.filter((item) => RELEASED_APPOINTMENT_STATUSES.has(item.status));
        if (ended.length) {
          const repaired = repair ? await this.recount(slot.id) : false;
          return ended.map((item) => finding("TERMINAL_APPOINTMENT_STILL_LINKED", item.id, repaired));
        }

        const linked = slot.appointments.length;
        const full = linked >= slot.capacity;
        if (slot.bookedCount === linked && (slot.status === "BOOKED") === full) return [];
        const missing = linked > 0 && (slot.bookedCount < linked || slot.status !== "BOOKED");
        return [
          finding(
            missing ? "LINKED_SLOT_NOT_BOOKED" : "ORPHAN_BOOKED_SLOT",
            missing ? slot.appointments[0]!.id : null,
            repair ? await this.recount(slot.id) : false,
          ),
        ];
      },
    );
    const findings = results.flat();

    return {
      policy: {
        weeklyScheduleChangesAffect: "NEWLY_GENERATED_SLOTS_ONLY",
        bookedSlots: "IMMUTABLE_WHILE_APPOINTMENT_IS_ACTIVE",
        unsafeMismatchRepair: "REPORT_ONLY",
      },
      scanned: slots.length,
      findingCount: findings.length,
      repairedCount: findings.filter((finding) => finding.repaired).length,
      findings,
    };
  }

  /**
   * Gỡ lịch đã kết thúc khỏi khung giờ rồi tính lại số người đã đặt và trạng thái từ các lịch đang gắn. Khóa dòng khung giờ
   * trước khi đếm nên không đếm sót người đang đặt dở. Số lịch vượt số chỗ thì để nguyên cho người xem lại.
   */
  private async recount(slotId: string) {
    return prisma.$transaction(async (tx) => {
      const [slot] = await tx.$queryRaw<Array<{ capacity: number; status: string }>>(
        Prisma.sql`SELECT "capacity", "status"::text AS "status" FROM "DoctorTimeSlot" WHERE "id" = ${slotId} FOR UPDATE`,
      );
      if (!slot) return false;
      await tx.appointment.updateMany({
        where: { timeSlotId: slotId, status: { in: [...RELEASED_APPOINTMENT_STATUSES] } },
        data: { timeSlotId: null, queueNumber: null },
      });
      const linked = await tx.appointment.count({ where: { timeSlotId: slotId } });
      if (linked > slot.capacity) return false;
      const reopen = slot.status === "BOOKED";
      await tx.doctorTimeSlot.update({
        where: { id: slotId },
        data: { bookedCount: linked, ...(linked === slot.capacity ? { status: "BOOKED", lockReason: null } : reopen ? { status: "AVAILABLE", lockReason: null } : {}) },
      });
      return true;
    });
  }
}

export default new ScheduleReconciliationService();
