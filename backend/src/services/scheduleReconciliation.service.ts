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
        WHERE slot."status" <> 'BOOKED'
          OR appointment."status"::text IN (${Prisma.join([...RELEASED_APPOINTMENT_STATUSES])})
          OR appointment."doctorId" IS DISTINCT FROM slot."doctorId"
          OR appointment."appointmentDate" IS DISTINCT FROM slot."date"
          OR appointment."startTime" IS DISTINCT FROM slot."startTime"
          OR appointment."endTime" IS DISTINCT FROM slot."endTime"
        UNION ALL
        SELECT slot."id", slot."updatedAt"
        FROM "DoctorTimeSlot" AS slot
        WHERE slot."status" = 'BOOKED'
          AND NOT EXISTS (SELECT 1 FROM "Appointment" AS appointment WHERE appointment."timeSlotId" = slot."id")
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
        appointment: {
          select: {
            id: true,
            doctorId: true,
            appointmentDate: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        },
      },
    });

    const results = await mapWithConcurrency(
      slots,
      getReconciliationConcurrency(),
      async (slot): Promise<ReconciliationFinding | null> => {
        const appointment = slot.appointment;
        const mismatched = Boolean(
          appointment &&
            (appointment.doctorId !== slot.doctorId ||
              appointment.appointmentDate.getTime() !== slot.date.getTime() ||
              appointment.startTime !== slot.startTime ||
              appointment.endTime !== slot.endTime),
        );

        if (mismatched) {
          return {
            type: "APPOINTMENT_SLOT_MISMATCH",
            slotId: slot.id,
            appointmentId: appointment?.id || null,
            repaired: false,
          };
        }

        if (!appointment && slot.status === "BOOKED") {
          return {
            type: "ORPHAN_BOOKED_SLOT",
            slotId: slot.id,
            appointmentId: null,
            repaired: repair ? await this.releaseOrphanSlot(slot.id) : false,
          };
        }

        if (!appointment) return null;

        if (RELEASED_APPOINTMENT_STATUSES.has(appointment.status)) {
          return {
            type: "TERMINAL_APPOINTMENT_STILL_LINKED",
            slotId: slot.id,
            appointmentId: appointment.id,
            repaired: repair
              ? await this.detachTerminalAppointment(slot.id, appointment.id)
              : false,
          };
        }

        if (slot.status !== "BOOKED") {
          return {
            type: "LINKED_SLOT_NOT_BOOKED",
            slotId: slot.id,
            appointmentId: appointment.id,
            repaired: repair
              ? await this.markLinkedSlotBooked(slot.id, appointment.id)
              : false,
          };
        }

        return null;
      },
    );
    const findings = results.filter(
      (finding): finding is ReconciliationFinding => finding !== null,
    );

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

  private async releaseOrphanSlot(slotId: string) {
    const result = await prisma.doctorTimeSlot.updateMany({
      where: { id: slotId, status: "BOOKED", appointment: { is: null } },
      data: { status: "AVAILABLE", lockReason: null },
    });
    return result.count === 1;
  }

  private async markLinkedSlotBooked(slotId: string, appointmentId: string) {
    const result = await prisma.doctorTimeSlot.updateMany({
      where: { id: slotId, appointment: { is: { id: appointmentId } } },
      data: { status: "BOOKED", lockReason: null },
    });
    return result.count === 1;
  }

  private async detachTerminalAppointment(slotId: string, appointmentId: string) {
    return prisma.$transaction(async (tx) => {
      const detached = await tx.appointment.updateMany({
        where: {
          id: appointmentId,
          timeSlotId: slotId,
          status: { in: [...RELEASED_APPOINTMENT_STATUSES] },
        },
        data: { timeSlotId: null },
      });
      if (detached.count !== 1) return false;

      await tx.doctorTimeSlot.update({
        where: { id: slotId },
        data: { status: "AVAILABLE", lockReason: null },
      });
      return true;
    });
  }
}

export default new ScheduleReconciliationService();
