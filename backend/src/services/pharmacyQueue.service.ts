import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { declaredAllergies } from "../utils/allergy.js";
import { AppError } from "../utils/appError.js";
import { allocateLines, sellableQuantity } from "../utils/stockBatch.js";
import { getVietnamNowParts, toDateOnly } from "../utils/time.js";
import { normalize, pageOf } from "./pharmacy.shared.js";
import StaffNotificationService from "./staffNotification.service.js";

// Hàng đợi quầy thuốc: máy chủ chia nhóm và xếp thứ tự trên toàn bộ đơn, mọi màn và thông báo của dược sĩ dùng chung.

export const QUEUE_GROUPS = ["READY", "WAITING_PAYMENT", "STALE", "DISPENSED"] as const;
export type QueueGroup = (typeof QUEUE_GROUPS)[number];
/** CLOSED: hóa đơn đã hủy hoặc hoàn, không còn là việc của quầy nên không nằm trong nhóm nào. */
type Classified = { id: string; group: QueueGroup | "CLOSED"; readyAt: Date };

/** Đơn cấp được mà quá số ngày này chưa ai đến lấy thì tách riêng, để hàng đợi hôm nay luôn ngắn. */
export const STALE_AFTER_DAYS = 7;

const queueSelect = {
  id: true,
  prescriptionCode: true,
  status: true,
  note: true,
  issuedAt: true,
  dispenseStatus: true,
  dispensedAt: true,
  dispenseNote: true,
  patient: { select: { id: true, fullName: true, phone: true } },
  doctor: { select: { title: true, user: { select: { fullName: true } } } },
  appointment: {
    select: {
      bookingCode: true,
      // Người được khám: có thể khác chủ tài khoản khi đặt lịch hộ.
      patientName: true,
      appointmentDate: true,
      startTime: true,
      patientInfo: { select: { allergies: true } },
      invoice: { select: { invoiceCode: true, status: true, paymentMethod: true } },
    },
  },
  dispensedBy: { select: { id: true, fullName: true } },
  items: {
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      medicineName: true,
      dosage: true,
      frequency: true,
      duration: true,
      quantity: true,
      unit: true,
      instruction: true,
      medicineId: true,
      dispensedQuantity: true,
      fulfillmentStatus: true,
      fulfillmentNote: true,
      medicine: { select: { id: true, code: true, name: true, unit: true } },
    },
  },
} satisfies Prisma.PrescriptionSelect;

type QueueRow = Prisma.PrescriptionGetPayload<{ select: typeof queueSelect }>;
type StockIssue = "SHORT" | "INACTIVE" | "NO_QUANTITY";
type StockPreview = {
  issue: StockIssue | null;
  available: number;
  lots: { batchNumber: string; expiryDate: string; quantity: number }[];
  unbatched: number;
};

class PharmacyQueueService {
  /**
   * Nhóm của từng đơn đã phát hành. Điều kiện "đã thu đủ tiền thuốc" phải khớp InvoiceMedicineService.medicineCoverage
   * (chốt chặn lúc cấp); test tích hợp so hai nơi với nhau.
   */
  private classified(where: Prisma.Sql) {
    // Gộp dòng thuốc và tiền một lượt thay cho dò từng đơn: hàng nghìn đơn vẫn nhanh.
    return Prisma.sql`
      WITH target AS MATERIALIZED (
        SELECT p."id", p."issuedAt", p."dispensedAt", p."dispenseStatus", inv."id" AS "invoiceId", inv."status" AS "invoiceStatus", inv."paidAt"
        FROM "Prescription" p
        JOIN "Appointment" a ON a."id" = p."appointmentId"
        JOIN "User" u ON u."id" = p."patientId"
        LEFT JOIN "Invoice" inv ON inv."appointmentId" = p."appointmentId"
        WHERE p."status" = 'ISSUED' AND ${where}
      ), money AS (
        SELECT t."id", max(s."paidAt") AS "supplementPaidAt",
          bool_or(
            pi."fulfillmentStatus" = 'PENDING' AND pi."quantity" > 0 AND m."unitPrice" > 0
            AND (t."invoiceStatus" IS DISTINCT FROM 'PAID' OR (main."id" IS NULL AND (s."id" IS NULL OR extra."refundedAt" IS NOT NULL)))
          ) AS "uncovered"
        FROM target t
        JOIN "PrescriptionItem" pi ON pi."prescriptionId" = t."id"
        LEFT JOIN "Medicine" m ON m."id" = pi."medicineId"
        LEFT JOIN "InvoiceItem" main ON main."prescriptionItemId" = pi."id" AND main."invoiceId" = t."invoiceId" AND main."refundedAt" IS NULL
        LEFT JOIN "InvoiceSupplementItem" extra ON extra."prescriptionItemId" = pi."id"
        LEFT JOIN "InvoiceSupplement" s ON s."id" = extra."supplementId" AND s."invoiceId" = t."invoiceId" AND s."status" = 'PAID'
        WHERE t."dispenseStatus" = 'NOT_DISPENSED'
        GROUP BY t."id"
      ), ready AS (
        SELECT t.*, money."uncovered", GREATEST(t."issuedAt", t."paidAt", money."supplementPaidAt") AS "readyAt"
        FROM target t LEFT JOIN money ON money."id" = t."id"
      )
      SELECT "id", "issuedAt", "dispensedAt", "readyAt",
        CASE
          WHEN "dispenseStatus" = 'DISPENSED' THEN 'DISPENSED'
          WHEN "invoiceStatus" IN ('CANCELLED', 'REFUNDED') THEN 'CLOSED'
          WHEN "uncovered" THEN 'WAITING_PAYMENT'
          WHEN "readyAt" < (now() AT TIME ZONE 'UTC') - make_interval(days => ${STALE_AFTER_DAYS}::int) THEN 'STALE'
          ELSE 'READY'
        END AS "group"
      FROM ready`;
  }

  /** Một nhóm theo trang, kèm số đơn của mọi nhóm với cùng từ khóa để biết đơn đang tìm nằm ở nhóm nào. */
  async list(query: { group?: QueueGroup; q?: string; page?: number; limit?: number }) {
    const group = query.group ?? "READY";
    const { page, limit, skip } = pageOf(query.page, query.limit);
    const search = normalize(query.q);
    const like = `%${(search ?? "").replace(/[\\%_]/g, "\\$&")}%`;
    const where = search
      ? Prisma.sql`(p."prescriptionCode" ILIKE ${like} OR a."bookingCode" ILIKE ${like} OR a."patientName" ILIKE ${like} OR u."fullName" ILIKE ${like} OR u."phone" LIKE ${like})`
      : Prisma.sql`TRUE`;
    // Mới nhất lên đầu: vừa trả tiền, vừa phát hành (chờ thu) hoặc vừa cấp.
    const order =
      group === "DISPENSED"
        ? Prisma.sql`c."dispensedAt" DESC NULLS LAST`
        : group === "WAITING_PAYMENT"
          ? Prisma.sql`c."issuedAt" DESC NULLS LAST`
          : Prisma.sql`c."readyAt" DESC NULLS LAST`;
    const [totals, found] = await Promise.all([
      prisma.$queryRaw<{ group: Classified["group"]; total: number }[]>(
        Prisma.sql`SELECT c."group", count(*)::int AS "total" FROM (${this.classified(where)}) c GROUP BY c."group"`,
      ),
      prisma.$queryRaw<Classified[]>(
        Prisma.sql`SELECT c."id", c."group", c."readyAt" FROM (${this.classified(where)}) c WHERE c."group" = ${group} ORDER BY ${order}, c."id" LIMIT ${limit}::int OFFSET ${skip}::int`,
      ),
    ]);
    const counts = Object.fromEntries(QUEUE_GROUPS.map((key) => [key, totals.find((row) => row.group === key)?.total ?? 0])) as Record<QueueGroup, number>;
    const total = counts[group];
    return { items: await this.load(found), counts, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async get(id: string) {
    const [prescription] = await this.load(await this.classify(Prisma.sql`p."id" = ${id}`));
    if (!prescription) throw new AppError("Không tìm thấy đơn thuốc đã phát hành", 404);
    return prescription;
  }

  /** Báo dược sĩ khi đơn đã đủ điều kiện cấp (mỗi đơn một lần), không báo lúc còn chờ thu tiền. */
  async notifyReady(target: { prescriptionId: string } | { appointmentId: string }) {
    const where = "prescriptionId" in target ? Prisma.sql`p."id" = ${target.prescriptionId}` : Prisma.sql`p."appointmentId" = ${target.appointmentId}`;
    const ready = (await this.classify(where)).filter((row) => row.group === "READY");
    if (!ready.length) return;
    // Đơn chỉ có thuốc tự mua thì quầy không có gì để lấy, không cần báo.
    const prescriptions = await prisma.prescription.findMany({
      where: { id: { in: ready.map((row) => row.id) }, items: { some: { fulfillmentStatus: "PENDING", medicineId: { not: null } } } },
      select: { id: true, prescriptionCode: true },
    });
    for (const { id, prescriptionCode } of prescriptions) {
      await StaffNotificationService.notifyRoles(["PHARMACIST"], {
        type: "PRESCRIPTION_ISSUED",
        title: "Có đơn thuốc cấp được ngay",
        body: `Đơn ${prescriptionCode} đã đủ điều kiện, chờ cấp thuốc tại quầy.`,
        entityType: "PRESCRIPTION",
        entityId: id,
        eventKey: `prescription:${id}:ready`,
      });
    }
  }

  private classify(where: Prisma.Sql) {
    return prisma.$queryRaw<Classified[]>(Prisma.sql`SELECT c."id", c."group", c."readyAt" FROM (${this.classified(where)}) c`);
  }

  private async load(found: Classified[]) {
    if (!found.length) return [];
    const rows = await prisma.prescription.findMany({ where: { id: { in: found.map((row) => row.id) } }, select: queueSelect });
    const stock = await this.previewStock(rows.filter((row) => row.dispenseStatus === "NOT_DISPENSED"));
    const byId = new Map(rows.map((row) => [row.id, row]));
    return found.flatMap(({ id, group, readyAt }) => {
      const row = byId.get(id);
      if (!row) return [];
      const { patientInfo, ...appointment } = row.appointment;
      const items = row.items.map((item) => ({ ...item, stock: stock.get(item.id) ?? null }));
      return [{
        ...row,
        group,
        readyAt,
        appointment: { ...appointment, allergies: declaredAllergies(patientInfo?.allergies) },
        items,
        stockIssueCount: items.filter((item) => item.stock?.issue).length,
      }];
    });
  }

  /** Với từng dòng sắp cấp: sẽ lấy lô nào, có đủ không. Dùng đúng phép chia lô của lúc cấp. */
  private async previewStock(rows: QueueRow[]) {
    const result = new Map<string, StockPreview>();
    const pendingOf = (row: QueueRow) => row.items.filter((item) => item.fulfillmentStatus === "PENDING" && item.medicineId);
    const ids = [...new Set(rows.flatMap((row) => pendingOf(row).map((item) => item.medicineId as string)))];
    if (!ids.length) return result;
    const medicines = await prisma.medicine.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        isActive: true,
        stockQuantity: true,
        batches: { where: { quantity: { gt: 0 } }, select: { id: true, batchNumber: true, expiryDate: true, quantity: true } },
      },
    });
    const today = getVietnamNowParts().date;
    const stockOf = new Map(medicines.map((medicine) => [medicine.id, { ...medicine, batches: medicine.batches.map((batch) => ({ ...batch, expiryDate: toDateOnly(batch.expiryDate) })) }]));
    for (const row of rows) {
      const lines = pendingOf(row);
      for (const medicineId of new Set(lines.map((item) => item.medicineId as string))) {
        const medicine = stockOf.get(medicineId);
        if (!medicine) continue;
        const own = lines.filter((item) => item.medicineId === medicineId);
        const available = Math.max(sellableQuantity(medicine.stockQuantity, medicine.batches, today), 0);
        const missing = own.some((item) => !item.quantity || item.quantity <= 0);
        const plan = missing ? null : allocateLines(medicine.batches, medicine.stockQuantity, own.map((item) => item.quantity as number), today);
        const issue: StockIssue | null = missing ? "NO_QUANTITY" : !medicine.isActive ? "INACTIVE" : plan ? null : "SHORT";
        own.forEach((item, index) => {
          const slice = plan?.[index];
          result.set(item.id, {
            issue,
            available,
            lots: (slice?.allocations ?? []).map(({ batchId, quantity }) => {
              const batch = medicine.batches.find((entry) => entry.id === batchId)!;
              return { batchNumber: batch.batchNumber, expiryDate: batch.expiryDate, quantity };
            }),
            unbatched: slice?.fromUnbatched ?? 0,
          });
        });
      }
    }
    return result;
  }
}

export default new PharmacyQueueService();
