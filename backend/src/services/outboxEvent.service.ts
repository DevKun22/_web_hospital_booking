import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import {
  getOutboxDispatchBatchSize,
  getOutboxDispatchConcurrency,
  getOutboxLeaseMs,
  getOutboxMaxAttempts,
  getOutboxRetentionDays,
} from "../config/environment.js";
import { databaseSchema, prisma } from "../config/prisma.js";
import { mapWithConcurrency } from "../utils/concurrency.js";
import AccountChangeNoticeService from "./accountChangeNotice.service.js";
import AppointmentEmailService, { parseAppointmentEmailPayload, type AppointmentEmailPayload } from "./appointmentEmail.service.js";
import type { AccountChangeKind } from "./emailTemplates/accountChange.template.js";
import { logger } from "../observability/logger.js";
import InvoiceMedicineService from "./invoiceMedicine.service.js";
import InvoiceService from "./invoice.service.js";
import PharmacyQueueService from "./pharmacyQueue.service.js";
import type { InvoiceActor } from "./invoice.shared.js";
import { signalWork } from "../utils/workSignal.js";

const MEDICINE_SYNC = "MEDICINE_SYNC";
const APPOINTMENT_INVOICE = "APPOINTMENT_INVOICE";
const appointmentInvoicePayload = z.object({ appointmentId: z.uuid() });
const medicineSyncPayload = z.object({
  target: z.enum(["PRESCRIPTION", "APPOINTMENT"]),
  targetId: z.uuid(),
  actor: z.object({ userId: z.uuid(), role: z.string().min(1) }).optional(),
});

type DatabaseClient = Prisma.TransactionClient | typeof prisma;

const ACCOUNT_CHANGE_NOTICE = "ACCOUNT_CHANGE_NOTICE";
const APPOINTMENT_EMAIL = "APPOINTMENT_EMAIL";
// Prisma adapter áp dụng `schema=` cho model query nhưng raw SQL cần qualify rõ.
// databaseSchema đã được config/prisma.ts kiểm tra chỉ chứa identifier an toàn.
const outboxEventTable = Prisma.raw(`"${databaseSchema}"."OutboxEvent"`);
const accountChangeKinds = new Set<AccountChangeKind>([
  "EMAIL_CHANGED",
  "PHONE_CHANGED",
  "ROLE_CHANGED",
  "PASSWORD_RESET",
  "PASSWORD_RESET_BY_EMAIL",
]);

type ClaimedOutboxEvent = {
  id: string;
  type: string;
  payload: Prisma.JsonValue;
  attempts: number;
};

const parseAccountChangePayload = (payload: Prisma.JsonValue) => {
  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    throw new Error("Invalid account change outbox payload");
  }
  const email = payload.email;
  const changes = payload.changes;
  if (
    typeof email !== "string" ||
    !Array.isArray(changes) ||
    changes.length === 0 ||
    !changes.every(
      (change): change is AccountChangeKind =>
        typeof change === "string" &&
        accountChangeKinds.has(change as AccountChangeKind),
    )
  ) {
    throw new Error("Invalid account change outbox payload");
  }
  return { email, changes };
};

class OutboxEventService {
  /** Mỗi khóa chỉ xếp một lần, kể cả khi hai giao dịch xếp cùng lúc: bản đến sau bỏ qua thay vì làm hỏng giao dịch. */
  private async insertOnce(client: DatabaseClient, data: Prisma.OutboxEventCreateManyInput & { dedupeKey: string }) {
    await client.outboxEvent.createMany({ data, skipDuplicates: true });
    return client.outboxEvent.findUniqueOrThrow({ where: { dedupeKey: data.dedupeKey } });
  }

  enqueueAccountChangeNotice(
    input: {
      email: string | null | undefined;
      changes: AccountChangeKind[];
      dedupeKey: string;
    },
    client: DatabaseClient,
  ) {
    if (!input.email || input.changes.length === 0) return null;
    return this.insertOnce(client, {
      type: ACCOUNT_CHANGE_NOTICE,
      dedupeKey: input.dedupeKey,
      payload: { email: input.email, changes: input.changes },
    });
  }

  /** Xếp thư lịch hẹn vào hộp đi trong cùng giao dịch; `availableAt` để hẹn giờ gửi thư nhắc. */
  enqueueAppointmentEmail(
    input: AppointmentEmailPayload & { dedupeKey: string; availableAt?: Date },
    client: DatabaseClient,
  ) {
    return this.insertOnce(client, {
      type: APPOINTMENT_EMAIL,
      dedupeKey: input.dedupeKey,
      payload: { appointmentId: input.appointmentId, kind: input.kind },
      ...(input.availableAt ? { availableAt: input.availableAt } : {}),
    });
  }

  enqueueMedicineSync(
    input: { target: "PRESCRIPTION" | "APPOINTMENT"; targetId: string; actor?: InvoiceActor; dedupeKey: string },
    client: DatabaseClient,
  ) {
    return this.insertOnce(client, {
      type: MEDICINE_SYNC,
      dedupeKey: input.dedupeKey,
      payload: {
        target: input.target,
        targetId: input.targetId,
        ...(input.actor ? { actor: { userId: input.actor.userId, role: input.actor.role } } : {}),
      },
    });
  }

  /** Lập hóa đơn cho lịch vừa khám xong, xếp trong cùng giao dịch hoàn tất khám. */
  enqueueAppointmentInvoice(appointmentId: string, client: DatabaseClient) {
    return this.insertOnce(client, {
      type: APPOINTMENT_INVOICE,
      dedupeKey: `appointment:${appointmentId}:completed:invoice`,
      payload: { appointmentId },
    });
  }

  private async claimDue(limit: number, now: Date, eventId?: string) {
    const leaseExpiredBefore = new Date(now.getTime() - getOutboxLeaseMs());
    return prisma.$transaction(async (tx) => {
      const events = await tx.$queryRaw<ClaimedOutboxEvent[]>(Prisma.sql`
        SELECT "id", "type", "payload", "attempts"
        FROM ${outboxEventTable}
        WHERE (
          ("status" = 'PENDING' AND "availableAt" <= ${now})
          OR ("status" = 'PROCESSING' AND "lockedAt" <= ${leaseExpiredBefore})
        )
        ${eventId ? Prisma.sql`AND "id" = ${eventId}` : Prisma.empty}
        ORDER BY "availableAt" ASC, "createdAt" ASC
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      `);
      if (events.length === 0) return [];

      await tx.outboxEvent.updateMany({
        where: { id: { in: events.map((event) => event.id) } },
        data: {
          status: "PROCESSING",
          lockedAt: now,
          attempts: { increment: 1 },
        },
      });
      return events.map((event) => ({ ...event, attempts: event.attempts + 1 }));
    });
  }

  private async deliver(event: ClaimedOutboxEvent) {
    if (event.type === ACCOUNT_CHANGE_NOTICE) {
      await AccountChangeNoticeService.send(
        parseAccountChangePayload(event.payload),
      );
      return;
    }
    if (event.type === APPOINTMENT_EMAIL) {
      await AppointmentEmailService.send(parseAppointmentEmailPayload(event.payload));
      return;
    }
    if (event.type === MEDICINE_SYNC) {
      const payload = medicineSyncPayload.parse(event.payload);
      if (payload.target === "PRESCRIPTION") {
        await InvoiceMedicineService.syncMedicineLines(payload.targetId, payload.actor);
        await PharmacyQueueService.notifyReady({ prescriptionId: payload.targetId });
      } else {
        await InvoiceMedicineService.syncAppointmentMedicine(payload.targetId, payload.actor);
        await PharmacyQueueService.notifyReady({ appointmentId: payload.targetId });
      }
      return;
    }
    if (event.type === APPOINTMENT_INVOICE) {
      const { appointmentId } = appointmentInvoicePayload.parse(event.payload);
      await InvoiceService.createForAppointment(appointmentId, {}).catch((error) => {
        // Đã có hóa đơn (lập tay hoặc lần chạy trước) là đã xong việc.
        if ((error as { code?: string }).code !== "INVOICE_ALREADY_EXISTS") throw error;
      });
      return;
    }
    throw new Error(`Unsupported outbox event type: ${event.type}`);
  }

  async dispatchDue(limit = getOutboxDispatchBatchSize(), now = new Date()) {
    return this.dispatchClaimed(await this.claimDue(Math.max(1, Math.min(limit, 200)), now), now);
  }

  async dispatchById(eventId: string, now = new Date()) {
    signalWork("notifications");
    return this.dispatchClaimed(await this.claimDue(1, now, eventId), now);
  }

  private async dispatchClaimed(events: ClaimedOutboxEvent[], now: Date) {
    const maxAttempts = getOutboxMaxAttempts();
    const results = await mapWithConcurrency(
      events,
      getOutboxDispatchConcurrency(),
      async (event) => {
        try {
          await this.deliver(event);
          await prisma.outboxEvent.updateMany({
            where: { id: event.id, status: "PROCESSING", lockedAt: now },
            data: {
              status: "PROCESSED",
              processedAt: new Date(),
              lockedAt: null,
              lastError: null,
            },
          });
          return "processed" as const;
        } catch (error) {
          const exhausted = event.attempts >= maxAttempts;
          const retryDelayMs = 30_000 * 2 ** Math.min(event.attempts - 1, 6);
          await prisma.outboxEvent.updateMany({
            where: { id: event.id, status: "PROCESSING", lockedAt: now },
            data: {
              status: exhausted ? "FAILED" : "PENDING",
              availableAt: exhausted
                ? now
                : new Date(now.getTime() + retryDelayMs),
              lockedAt: null,
              lastError: (error instanceof Error
                ? error.message
                : "Unknown outbox delivery error"
              ).slice(0, 1_000),
            },
          });
          logger.error(
            `[OUTBOX] event=${event.id} type=${event.type} attempt=${event.attempts} failed:`,
            error,
          );
          return exhausted ? ("failed" as const) : ("retry" as const);
        }
      },
    );

    return {
      scanned: events.length,
      processed: results.filter((result) => result === "processed").length,
      retrying: results.filter((result) => result === "retry").length,
      failed: results.filter((result) => result === "failed").length,
    };
  }

  async cleanupProcessed(now = new Date()) {
    const before = new Date(
      now.getTime() - getOutboxRetentionDays() * 24 * 60 * 60 * 1_000,
    );
    const result = await prisma.outboxEvent.deleteMany({
      where: { status: "PROCESSED", processedAt: { lte: before } },
    });
    return { deletedCount: result.count, before };
  }
}

export default new OutboxEventService();
