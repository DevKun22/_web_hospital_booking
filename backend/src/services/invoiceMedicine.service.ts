import { Prisma } from "../../generated/prisma/client.js";
import { writeAppointmentLog } from "./appointmentLog.service.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { desiredMedicineLine, diffMedicineLines, type BillableItem } from "../utils/medicineBilling.js";
import { NO_BILLING } from "../utils/prescriptionState.js";
import { CODE_PREFIX, generateDatedCode } from "../utils/datedCode.js";
import { normalizeOptionalString } from "../utils/text.js";
import { generateUniqueCode } from "../utils/uniqueCode.js";
import AuditLogService from "./auditLog.service.js";
import { logger } from "../observability/logger.js";
import PharmacyQueueService from "./pharmacyQueue.service.js";
import PatientEventNotificationService from "./patientEventNotification.service.js";
import StaffNotificationService from "./staffNotification.service.js";
import { billableItemSelect, blockingOnlinePaymentWhere, invoiceSelect, withRefundInProgress, type InvoiceActor, type PayInvoiceInput } from "./invoice.shared.js";

// Tiền thuốc trên hóa đơn: đồng bộ từ đơn thuốc, hóa đơn bổ sung thu tại quầy, điều kiện cấp thuốc và hoàn tiền thuốc không
// được cấp. Hóa đơn chính (lập, thu, hủy, hoàn tiền toàn phần) nằm ở invoice.service.ts.
type MedicineCoverage = { billableAmount: number; invoiceStatus: "UNPAID" | "PAID" | "CANCELLED" | "REFUNDED" | null; covered: boolean };
const NOTHING_TO_COVER: MedicineCoverage = { billableAmount: 0, invoiceStatus: null, covered: true };

/**
 * Hóa đơn còn tiền chờ hoàn: tiền thuốc không được cấp, hoặc yêu cầu gửi VNPay chưa có kết quả. Đi từ các dòng thuốc không cấp
 * (ít) tới hóa đơn, thay vì quét mọi hóa đơn đã thu. Danh sách chờ hoàn và số đếm trên menu dùng chung.
 */
export const invoicesAwaitingRefundSql = Prisma.sql`
  WITH undelivered AS (
    SELECT "id" FROM "PrescriptionItem" WHERE "fulfillmentStatus" IN ('OUTSIDE', 'OUT_OF_STOCK')
    UNION
    SELECT pi."id" FROM "Prescription" p JOIN "PrescriptionItem" pi ON pi."prescriptionId" = p."id" WHERE p."status" = 'CANCELLED'
  )
  SELECT inv."id" FROM undelivered u
  JOIN "InvoiceItem" l ON l."prescriptionItemId" = u."id" AND l."type" = 'MEDICINE' AND l."refundedAt" IS NULL
  JOIN "Invoice" inv ON inv."id" = l."invoiceId" AND inv."status" = 'PAID' AND inv."refundRequestId" IS NULL
  UNION
  SELECT inv."id" FROM undelivered u
  JOIN "InvoiceSupplementItem" l ON l."prescriptionItemId" = u."id" AND l."refundedAt" IS NULL
  JOIN "InvoiceSupplement" s ON s."id" = l."supplementId" AND s."status" = 'PAID'
  JOIN "Invoice" inv ON inv."id" = s."invoiceId" AND inv."status" = 'PAID' AND inv."refundRequestId" IS NULL
  UNION
  SELECT "id" FROM "Invoice" WHERE "status" = 'PAID' AND "refundRequestId" IS NOT NULL
  UNION
  SELECT "invoiceId" FROM "PaymentTransaction" WHERE "surplusReason" IS NOT NULL AND "refundedAt" IS NULL
`;

class InvoiceMedicineService {
  /** Đồng bộ tiền thuốc của mọi đơn đã phát hành của một lịch (gọi sau khi hóa đơn được thanh toán). */
  async syncAppointmentMedicine(appointmentId: string, actor?: InvoiceActor) {
    const prescriptions = await prisma.prescription.findMany({
      where: { appointmentId, status: "ISSUED" },
      orderBy: { issuedAt: "asc" },
      select: { id: true },
    });
    for (const prescription of prescriptions) {
      await this.syncMedicineLines(prescription.id, actor);
    }
  }

  /**
   * Đồng bộ dòng tiền thuốc của một đơn vào hóa đơn của lịch: thêm dòng còn thiếu, chỉnh số lượng, gỡ dòng đã hết
   * hàng hoặc người khám tự mua. Mỗi dòng hóa đơn gắn với một dòng đơn nên gọi lại nhiều lần không tính tiền hai
   * lần. Gọi lúc phát hành đơn và lúc dược sĩ cấp thuốc.
   * Hóa đơn đã thanh toán, đã hủy hoặc đang có giao dịch trực tuyến chờ thì không sửa được: nếu có chênh lệch thì
   * báo nhân viên tiếp nhận xử lý. Chưa có hóa đơn thì không làm gì, tiền thuốc sẽ được tính khi lập hóa đơn.
   */
  async syncMedicineLines(prescriptionId: string, actor?: InvoiceActor) {
    const prescription = await prisma.prescription.findUnique({
      where: { id: prescriptionId },
      select: { id: true, status: true, appointmentId: true, prescriptionCode: true, items: { orderBy: { sortOrder: "asc" }, select: billableItemSelect } },
    });
    if (!prescription) return { outcome: "NO_PRESCRIPTION" as const, amount: 0 };
    const invoiceRef = await prisma.invoice.findUnique({
      where: { appointmentId: prescription.appointmentId },
      select: { id: true, invoiceCode: true, patientId: true },
    });
    if (!invoiceRef) return { outcome: "NO_INVOICE" as const, amount: 0 };
    const result = await prisma.$transaction(async (tx) => {
      // Đọc lại sau khi khóa để đồng bộ từ trạng thái mới nhất của đơn.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Prescription" WHERE "id" = ${prescriptionId} FOR UPDATE`);
      const prescription = await tx.prescription.findUniqueOrThrow({
        where: { id: prescriptionId },
        select: { appointmentId: true, status: true, items: { orderBy: { sortOrder: "asc" }, select: billableItemSelect } },
      });
      const items: BillableItem[] = prescription.status === "ISSUED" ? prescription.items : [];
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceRef.id} FOR UPDATE`);
      const invoice = await tx.invoice.findUniqueOrThrow({
        where: { id: invoiceRef.id },
        select: {
          status: true,
          totalAmount: true,
          finalAmount: true,
          items: { select: { id: true, sortOrder: true, quantity: true, unitPrice: true, prescriptionItemId: true } },
        },
      });
      const itemIds = new Set(prescription.items.map((item) => item.id));
      const existing = invoice.items
        .filter((line) => line.prescriptionItemId && itemIds.has(line.prescriptionItemId))
        .map((line) => ({ id: line.id, prescriptionItemId: line.prescriptionItemId as string, quantity: line.quantity, unitPrice: line.unitPrice }));
      const diff = diffMedicineLines(items, existing);
      if (invoice.status === "PAID") {
        // Hóa đơn đã thu thì không sửa: tiền thuốc mới thành hóa đơn bổ sung thu tại quầy; dòng đã thu mà nay không cấp thì
        // báo hoàn tiền (đã có luồng ghi nhận hoàn tiền thuốc).
        const supplement = await this.syncSupplement(tx, invoiceRef.id, prescription.items, items);
        const blockedDelta = diff.remove.reduce((sum, line) => sum - line.amount, 0) + diff.update.reduce((sum, line) => sum + line.amount, 0) - supplement.awaitingRefund;
        if (diff.remove.length > 0 || diff.update.length > 0 || supplement.awaitingRefund > 0) return { outcome: "BLOCKED" as const, delta: blockedDelta, supplementCode: supplement.createdCode };
        return supplement.changed
          ? { outcome: "SUPPLEMENT" as const, delta: supplement.delta, supplementCode: supplement.createdCode }
          : { outcome: "NO_CHANGE" as const, delta: 0 };
      }
      if (diff.add.length === 0 && diff.update.length === 0 && diff.remove.length === 0) {
        return { outcome: "NO_CHANGE" as const, delta: 0 };
      }
      if (invoice.status !== "UNPAID") return { outcome: "BLOCKED" as const, delta: diff.delta };
      const pendingPayment = await tx.paymentTransaction.count({
        where: { invoiceId: invoiceRef.id, ...blockingOnlinePaymentWhere() },
      });
      if (pendingPayment > 0) return { outcome: "BLOCKED" as const, delta: diff.delta };

      await this.applyMedicineDiff(tx, {
        invoiceId: invoiceRef.id,
        appointmentId: prescription.appointmentId,
        prescriptionId,
        invoice,
        diff,
        actor,
      });
      return { outcome: "SYNCED" as const, delta: diff.delta };
    });

    await this.notifyMedicineSync(result, prescription, invoiceRef);
    return { outcome: result.outcome, amount: result.delta };
  }


  /** Ghi chênh lệch dòng thuốc vào hóa đơn chưa thanh toán (gọi trong giao dịch đã khóa hóa đơn). */
  private async applyMedicineDiff(
    tx: Prisma.TransactionClient,
    params: {
      invoiceId: string;
      appointmentId: string;
      prescriptionId: string;
      invoice: { totalAmount: number; finalAmount: number; items: { sortOrder: number }[] };
      diff: ReturnType<typeof diffMedicineLines>;
      actor?: InvoiceActor;
    },
  ) {
    const { invoiceId, appointmentId, prescriptionId, invoice, diff, actor } = params;
    let nextOrder = Math.max(-1, ...invoice.items.map((line) => line.sortOrder)) + 1;
    if (diff.add.length > 0) {
      await tx.invoiceItem.createMany({
        data: diff.add.map((line) => ({
          invoiceId: invoiceId,
          type: "MEDICINE" as const,
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          amount: line.amount,
          sortOrder: nextOrder++,
          prescriptionItemId: line.prescriptionItemId,
        })),
      });
    }
    for (const line of diff.update) {
      await tx.invoiceItem.update({ where: { id: line.id }, data: { quantity: line.quantity, amount: line.amount } });
    }
    if (diff.remove.length > 0) {
      await tx.invoiceItem.deleteMany({ where: { id: { in: diff.remove.map((line) => line.id) } } });
    }
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { totalAmount: invoice.totalAmount + diff.delta, finalAmount: invoice.finalAmount + diff.delta },
    });
    await tx.appointment.update({
      where: { id: appointmentId },
      data: { finalAmount: invoice.finalAmount + diff.delta },
    });
    await writeAppointmentLog(tx, {
      appointmentId,
      action: "INVOICE_CREATED",
      note: "Đã cập nhật tiền thuốc trong hóa đơn",
      actorId: actor?.userId,
    });
    await AuditLogService.record(
      {
        actor: actor ? { userId: actor.userId, role: actor.role } : null,
        action: "INVOICE_ADJUSTED",
        targetType: "INVOICE",
        targetId: invoiceId,
        meta: {
          reason: "MEDICINE_SYNC",
          prescriptionId,
          before: { finalAmount: invoice.finalAmount },
          after: { finalAmount: invoice.finalAmount + diff.delta },
        },
      },
      tx,
    );
  }

  /** Báo nhân viên khi tiền thuốc phát sinh hóa đơn bổ sung hoặc không sửa được hóa đơn. */
  private async notifyMedicineSync(
    result: { outcome: string; delta?: number; supplementCode?: string | null },
    prescription: { id: string; prescriptionCode: string },
    invoiceRef: { id: string; invoiceCode: string },
  ) {
    const prescriptionId = prescription.id;
    const delta = result.delta ?? 0;
    if (result.outcome === "SUPPLEMENT" && "supplementCode" in result && result.supplementCode) {
      await StaffNotificationService.notifyRoles(["STAFF", "ADMIN"], {
        type: "INVOICE_CREATED",
        title: "Có hóa đơn bổ sung tiền thuốc cần thu",
        body: `Đơn ${prescription.prescriptionCode} phát hành sau khi hóa đơn ${invoiceRef.invoiceCode} đã thanh toán. Hóa đơn bổ sung ${result.supplementCode} (${Math.abs(delta).toLocaleString("vi-VN")} đ) cần thu trước khi dược sĩ cấp thuốc.`,
        entityType: "INVOICE",
        entityId: invoiceRef.id,
        eventKey: `invoice:${invoiceRef.id}:supplement:${result.supplementCode}`,
      });
    }
    if (result.outcome === "BLOCKED") {
      await StaffNotificationService.notifyRoles(["STAFF", "ADMIN"], {
        type: "INVOICE_CREATED",
        title: "Tiền thuốc chưa tính vào hóa đơn",
        body: `Đơn ${prescription.prescriptionCode} có thay đổi tiền thuốc (${Math.abs(delta).toLocaleString("vi-VN")} đ) nhưng hóa đơn ${invoiceRef.invoiceCode} không còn sửa được. ${delta < 0 ? "Thuốc không được cấp: quản trị viên ghi nhận hoàn tiền thuốc ở chi tiết hóa đơn sau khi hoàn tiền cho người khám." : "Tiền thuốc sẽ được tính thành hóa đơn bổ sung khi hóa đơn này được thanh toán."}`,
        entityType: "INVOICE",
        entityId: invoiceRef.id,
        eventKey: `invoice:${invoiceRef.id}:medicine-blocked:${prescriptionId}:${delta}`,
      });
    }
  }

  // ---- Hóa đơn bổ sung tiền thuốc ----------------------------------------------------------------------------

  /**
   * Đồng bộ hóa đơn bổ sung của một hóa đơn đã thanh toán (gọi trong giao dịch đã khóa hóa đơn). Dòng thuốc cần tính
   * tiền mà chưa có trên hóa đơn chính hay hóa đơn bổ sung nào thì vào hóa đơn bổ sung chưa thu (tạo mới nếu chưa có);
   * dòng trên hóa đơn bổ sung chưa thu mà nay không cấp nữa thì gỡ ra. Hóa đơn bổ sung đã thu không sửa.
   */
  private async syncSupplement(
    tx: Prisma.TransactionClient,
    invoiceId: string,
    allItems: BillableItem[],
    wantedItems: BillableItem[],
  ) {
    const itemIds = new Set(allItems.map((item) => item.id));
    const mainLines = await tx.invoiceItem.findMany({
      where: { invoiceId, prescriptionItemId: { in: [...itemIds] } },
      select: { prescriptionItemId: true },
    });
    const onMain = new Set(mainLines.map((line) => line.prescriptionItemId as string));
    const supplementLines = await tx.invoiceSupplementItem.findMany({
      where: { prescriptionItemId: { in: [...itemIds] }, supplement: { invoiceId, status: { not: "CANCELLED" } } },
      select: { id: true, supplementId: true, prescriptionItemId: true, amount: true, refundedAt: true, supplement: { select: { status: true } } },
    });
    const onSupplement = new Map(supplementLines.map((line) => [line.prescriptionItemId, line]));

    const toAdd: NonNullable<ReturnType<typeof desiredMedicineLine>>[] = [];
    const wantedIds = new Set<string>();
    for (const item of wantedItems) {
      const line = desiredMedicineLine(item);
      if (!line) continue;
      wantedIds.add(item.id);
      if (!onMain.has(item.id) && !onSupplement.has(item.id)) toAdd.push(line);
    }
    // Dòng trên hóa đơn bổ sung chưa thu mà không còn cần tính tiền.
    const toRemove = supplementLines.filter((line) => line.supplement.status === "UNPAID" && !wantedIds.has(line.prescriptionItemId));
    // Đã thu ở hóa đơn bổ sung mà nay không cấp: không sửa hóa đơn, chuyển sang chờ hoàn.
    const awaitingRefund = supplementLines
      .filter((line) => line.supplement.status === "PAID" && !line.refundedAt && !wantedIds.has(line.prescriptionItemId))
      .reduce((sum, line) => sum + line.amount, 0);
    if (toAdd.length === 0 && toRemove.length === 0) return { changed: false, delta: 0, awaitingRefund, createdCode: null as string | null };

    let target = await tx.invoiceSupplement.findFirst({
      where: { invoiceId, status: "UNPAID" },
      orderBy: { createdAt: "asc" },
      select: { id: true, supplementCode: true, amount: true },
    });
    let createdCode: string | null = null;
    if (!target && toAdd.length > 0) {
      const supplementCode = await this.generateUniqueSupplementCode(tx);
      target = await tx.invoiceSupplement.create({ data: { supplementCode, invoiceId, amount: 0 }, select: { id: true, supplementCode: true, amount: true } });
      createdCode = supplementCode;
    }
    let delta = 0;
    if (target) {
      if (toRemove.length > 0) {
        await tx.invoiceSupplementItem.deleteMany({ where: { id: { in: toRemove.map((line) => line.id) } } });
        delta -= toRemove.reduce((sum, line) => sum + line.amount, 0);
      }
      if (toAdd.length > 0) {
        await tx.invoiceSupplementItem.createMany({
          data: toAdd.map((line) => ({
            supplementId: target!.id,
            prescriptionItemId: line.prescriptionItemId,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            amount: line.amount,
          })),
        });
        delta += toAdd.reduce((sum, line) => sum + line.amount, 0);
      }
      const amount = target.amount + delta;
      await tx.invoiceSupplement.update({
        where: { id: target.id },
        data: { amount, status: amount <= 0 ? "CANCELLED" : "UNPAID" },
      });
    }
    return { changed: true, delta, awaitingRefund, createdCode: createdCode ?? (target && toAdd.length > 0 ? target.supplementCode : null) };
  }

  /** Thu tại quầy một hóa đơn bổ sung tiền thuốc. Không thu qua cổng online. */
  async paySupplement(invoiceId: string, supplementId: string, input: PayInvoiceInput, actorId?: string) {
    if (input.paymentMethod === "VNPAY") {
      throw new AppError("Hóa đơn bổ sung chỉ thu tại quầy", 400, "SUPPLEMENT_ONLINE_NOT_SUPPORTED");
    }
    const paymentReference = normalizeOptionalString(input.paymentReference);
    if (["CARD", "BANK_TRANSFER"].includes(input.paymentMethod) && !paymentReference) {
      throw new AppError("Vui lòng nhập mã tham chiếu cho thanh toán thẻ hoặc chuyển khoản", 400, "PAYMENT_REFERENCE_REQUIRED");
    }
    const invoice = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`);
      const supplement = await tx.invoiceSupplement.findFirst({
        where: { id: supplementId, invoiceId },
        select: { id: true, status: true, supplementCode: true, amount: true, invoice: { select: { appointmentId: true, status: true } } },
      });
      if (!supplement) throw new AppError("Không tìm thấy hóa đơn bổ sung", 404);
      if (supplement.status !== "UNPAID" || supplement.invoice.status !== "PAID") {
        throw new AppError("Hóa đơn bổ sung đã được xử lý ở thao tác khác. Vui lòng tải lại dữ liệu.", 409, "INVOICE_STATE_CONFLICT");
      }
      const claimed = await tx.invoiceSupplement.updateMany({
        where: { id: supplementId, status: "UNPAID" },
        data: { status: "PAID", paymentMethod: input.paymentMethod, paymentReference, paidAt: new Date(), collectedById: actorId },
      });
      if (claimed.count !== 1) {
        throw new AppError("Hóa đơn bổ sung đã được xử lý ở thao tác khác. Vui lòng tải lại dữ liệu.", 409, "INVOICE_STATE_CONFLICT");
      }
      await writeAppointmentLog(tx, {
        appointmentId: supplement.invoice.appointmentId,
        action: "PAYMENT_RECORDED",
        note: `Đã thu hóa đơn bổ sung tiền thuốc ${supplement.supplementCode} (${input.paymentMethod}${paymentReference ? ` · ${paymentReference}` : ""})`,
        actorId,
      });
      await AuditLogService.record(
        {
          actor: actorId ? { userId: actorId, role: "STAFF" } : null,
          action: "INVOICE_ADJUSTED",
          targetType: "INVOICE",
          targetId: invoiceId,
          meta: { reason: "SUPPLEMENT_PAID", supplementCode: supplement.supplementCode, amount: supplement.amount, paymentMethod: input.paymentMethod, paymentReference },
        },
        tx,
      );
      return tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: invoiceSelect });
    });
    await this.notifyPharmacy(invoiceId);
    return invoice;
  }

  /** Báo quầy thuốc sau khi đã thu tiền; lỗi báo tin không được làm hỏng việc thu. */
  private async notifyPharmacy(invoiceId: string) {
    try {
      const { appointmentId } = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, select: { appointmentId: true } });
      await PharmacyQueueService.notifyReady({ appointmentId });
    } catch (error) {
      logger.error("[PHARMACY_QUEUE] cannot notify pharmacists:", error);
    }
  }

  private generateUniqueSupplementCode(tx: Prisma.TransactionClient) {
    return generateUniqueCode(
      () => generateDatedCode(CODE_PREFIX.invoiceSupplement),
      async (supplementCode) => Boolean(await tx.invoiceSupplement.findUnique({ where: { supplementCode }, select: { id: true } })),
      "Không thể tạo mã hóa đơn bổ sung",
    );
  }

  // ---- Hoàn tiền thuốc một phần ------------------------------------------------------------------------------

  // Dòng tiền thuốc ĐÃ THU (hóa đơn chính đã thanh toán hoặc hóa đơn bổ sung đã thu) mà thuốc không được cấp (đơn đã huỷ,
  // kho hết hàng, người khám tự mua) và chưa hoàn. Chỉ dòng gắn dòng đơn thuốc mới có thể thuộc nhóm này.
  async refundableMedicineLines(
    client: Prisma.TransactionClient | typeof prisma,
    invoiceIds: string[],
  ) {
    const [mainLines, supplementLines] = await Promise.all([
      client.invoiceItem.findMany({
        where: { invoiceId: { in: invoiceIds }, type: "MEDICINE", prescriptionItemId: { not: null }, refundedAt: null, invoice: { status: "PAID", refundRequestId: null } },
        orderBy: { sortOrder: "asc" },
        select: { id: true, invoiceId: true, description: true, amount: true, prescriptionItemId: true },
      }),
      client.invoiceSupplementItem.findMany({
        where: { refundedAt: null, supplement: { invoiceId: { in: invoiceIds }, status: "PAID", invoice: { status: "PAID", refundRequestId: null } } },
        orderBy: { createdAt: "asc" },
        select: { id: true, description: true, amount: true, prescriptionItemId: true, supplement: { select: { invoiceId: true } } },
      }),
    ]);
    const lines = [
      ...mainLines.map((line) => ({ ...line, prescriptionItemId: line.prescriptionItemId as string, source: "MAIN" as const })),
      ...supplementLines.map(({ supplement, ...line }) => ({ ...line, invoiceId: supplement.invoiceId, source: "SUPPLEMENT" as const })),
    ];
    if (lines.length === 0) return [];
    const items = await client.prescriptionItem.findMany({
      where: { id: { in: lines.map((line) => line.prescriptionItemId) } },
      select: { id: true, fulfillmentStatus: true, prescription: { select: { status: true } } },
    });
    const reasons = new Map<string, "CANCELLED" | "OUTSIDE" | "OUT_OF_STOCK">();
    for (const item of items) {
      if (item.prescription.status === "CANCELLED") reasons.set(item.id, "CANCELLED");
      else if (item.fulfillmentStatus === "OUTSIDE" || item.fulfillmentStatus === "OUT_OF_STOCK") reasons.set(item.id, item.fulfillmentStatus);
    }
    return lines.flatMap((line) => {
      const reason = reasons.get(line.prescriptionItemId);
      return reason ? [{ ...line, reason }] : [];
    });
  }

  /** Mã các hóa đơn còn tiền chờ hoàn: tiền thuốc không được cấp, khoản trả thừa, hoặc yêu cầu gửi VNPay chưa có kết quả. */
  async invoiceIdsAwaitingRefund() {
    const rows = await prisma.$queryRaw<{ id: string }[]>(invoicesAwaitingRefundSql);
    return rows.map((row) => row.id);
  }

  /**
   * Gắn vào hóa đơn các số liệu để nhìn một chỗ là đủ: còn phải thu (kể cả hóa đơn bổ sung), đang chờ hoàn, và mỗi
   * dòng thuốc thuộc đơn nào.
   */
  async withLedger<
    T extends {
      id: string;
      status: string;
      finalAmount: number;
      refundRequestId: string | null;
      refundAttemptedAt: Date | null;
      items: { id: string; prescriptionItemId: string | null }[];
      supplements: { amount: number; status: string; items: { id: string; prescriptionItemId: string }[] }[];
    },
  >(invoices: T[]) {
    const pending = await this.refundableMedicineLines(prisma, invoices.map((invoice) => invoice.id));
    const itemIds = invoices.flatMap((invoice) => [
      ...invoice.items.flatMap((line) => (line.prescriptionItemId ? [line.prescriptionItemId] : [])),
      ...invoice.supplements.flatMap((supplement) => supplement.items.map((line) => line.prescriptionItemId)),
    ]);
    const prescriptionItems = itemIds.length
      ? await prisma.prescriptionItem.findMany({
          where: { id: { in: itemIds } },
          select: { id: true, prescription: { select: { prescriptionCode: true, status: true } } },
        })
      : [];
    const prescriptions = new Map(prescriptionItems.map((item) => [item.id, item.prescription]));
    const pendingIds = new Set(pending.map((line) => line.id));
    const describe = <L extends { id: string; prescriptionItemId: string | null }>(line: L) => {
      const prescription = line.prescriptionItemId ? prescriptions.get(line.prescriptionItemId) : undefined;
      return {
        ...line,
        prescriptionCode: prescription?.prescriptionCode ?? null,
        prescriptionCancelled: prescription?.status === "CANCELLED",
        refundPending: pendingIds.has(line.id),
      };
    };
    return invoices.map((invoice) => ({
      ...withRefundInProgress(invoice),
      items: invoice.items.map(describe),
      supplements: invoice.supplements.map((supplement) => ({ ...supplement, items: supplement.items.map(describe) })),
      amountDue:
        (invoice.status === "UNPAID" ? invoice.finalAmount : 0) +
        (invoice.status === "PAID" ? invoice.supplements.filter((supplement) => supplement.status === "UNPAID").reduce((sum, supplement) => sum + supplement.amount, 0) : 0),
      refundPendingAmount: pending.filter((line) => line.invoiceId === invoice.id).reduce((sum, line) => sum + line.amount, 0),
    }));
  }

  /** Tiền của một đơn thuốc: đã thu, còn phải thu, chờ hoàn, đã hoàn. */
  async prescriptionBilling(prescriptionId: string) {
    return (await this.prescriptionBillings([prescriptionId])).get(prescriptionId) ?? { ...NO_BILLING };
  }

  /** Như trên cho nhiều đơn, chỉ một lượt truy vấn. */
  async prescriptionBillings(prescriptionIds: string[]) {
    const items = prescriptionIds.length
      ? await prisma.prescriptionItem.findMany({
          where: { prescriptionId: { in: prescriptionIds } },
          select: { id: true, prescriptionId: true, fulfillmentStatus: true, prescription: { select: { status: true } } },
        })
      : [];
    const results = new Map(prescriptionIds.map((id) => [id, { ...NO_BILLING, documents: [] as string[] }]));
    const owner = new Map(items.map((item) => [item.id, item]));
    const ids = [...owner.keys()];
    const [mainLines, supplementLines] = ids.length
      ? await Promise.all([
          prisma.invoiceItem.findMany({
            where: { prescriptionItemId: { in: ids } },
            select: { prescriptionItemId: true, amount: true, refundedAt: true, invoice: { select: { status: true, invoiceCode: true, refundRequestId: true } } },
          }),
          prisma.invoiceSupplementItem.findMany({
            // Quầy chỉ thu hóa đơn bổ sung khi hóa đơn chính đã thanh toán: khoản chưa thu của hóa đơn đã hoàn không còn phải trả.
            where: { prescriptionItemId: { in: ids }, supplement: { OR: [{ status: { not: "UNPAID" } }, { invoice: { status: "PAID" } }] } },
            select: { prescriptionItemId: true, amount: true, refundedAt: true, supplement: { select: { status: true, supplementCode: true, invoiceId: true } } },
          }),
        ])
      : [[], []];
    const supplementInvoiceIds = [...new Set(supplementLines.filter((line) => line.supplement.status === "PAID" && !line.refundedAt).map((line) => line.supplement.invoiceId))];
    const sentInvoices = new Set(
      supplementInvoiceIds.length
        ? (await prisma.invoice.findMany({ where: { id: { in: supplementInvoiceIds }, refundRequestId: { not: null } }, select: { id: true } })).map((invoice) => invoice.id)
        : [],
    );
    const lines = [
      ...mainLines.map((line) => ({ ...line, code: line.invoice.invoiceCode, status: line.invoice.status as string, atCounter: false, refundSent: Boolean(line.invoice.refundRequestId) })),
      // Hóa đơn bổ sung chỉ thu tại quầy.
      ...supplementLines.map((line) => ({ ...line, code: line.supplement.supplementCode, status: line.supplement.status as string, atCounter: true, refundSent: sentInvoices.has(line.supplement.invoiceId) })),
    ];
    for (const line of lines) {
      const item = line.prescriptionItemId ? owner.get(line.prescriptionItemId) : undefined;
      const result = item && results.get(item.prescriptionId);
      if (!item || !result) continue;
      if (!result.documents.includes(line.code)) result.documents.push(line.code);
      if (line.refundedAt || line.status === "REFUNDED") result.refunded += line.amount;
      else if (line.status === "UNPAID") {
        result.unpaid += line.amount;
        if (line.atCounter) result.unpaidAtCounter += line.amount;
      } else if (line.status === "PAID") {
        result.collected += line.amount;
        const notDelivered = item.prescription.status === "CANCELLED" || item.fulfillmentStatus === "OUTSIDE" || item.fulfillmentStatus === "OUT_OF_STOCK";
        if (notDelivered && !line.refundSent) result.refundPending += line.amount;
      }
    }
    return results;
  }

  /** Các dòng tiền thuốc đang chờ hoàn của một hóa đơn đã thanh toán, kèm tổng tiền. */
  async listRefundableMedicine(invoiceId: string) {
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      select: { id: true, status: true, paymentMethod: true, refundedAmount: true },
    });
    if (!invoice) throw new AppError("Không tìm thấy hóa đơn", 404);
    const lines = invoice.status === "PAID" ? await this.refundableMedicineLines(prisma, [invoiceId]) : [];
    return {
      status: invoice.status,
      paymentMethod: invoice.paymentMethod,
      refundedAmount: invoice.refundedAmount,
      lines,
      total: lines.reduce((sum, line) => sum + line.amount, 0),
    };
  }

  /**
   * Ghi nhận đã hoàn tiền các dòng thuốc không được cấp của hóa đơn đã thanh toán. Tiền được hoàn ở cổng thanh
   * toán hoặc bằng tiền mặt (hệ thống không tự gọi VNPAY cho hoàn một phần); đây chỉ là sổ đối soát. Hóa đơn
   * vẫn PAID, refundedAmount tăng đúng bằng tiền các dòng được hoàn. Thanh toán VNPAY cần mã tham chiếu hoàn tiền.
   */
  async recordMedicineRefund(
    id: string,
    input: { refundReference?: string | null; note?: string | null },
    actor: { userId: string; role: string },
    ipAddress?: string,
    // Bù trừ tại quầy: trừ tiền cần hoàn vào hóa đơn bổ sung chưa thu, chỉ thu phần chênh bằng tiền mặt.
    offset?: { expectedCollect: number },
  ) {
    let reference = normalizeOptionalString(input.refundReference);
    const note = normalizeOptionalString(input.note);
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`);
      const invoice = await tx.invoice.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentReference: true,
          appointmentId: true,
          invoiceCode: true,
          patientId: true,
          refundedAmount: true,
          appointment: { select: { bookingCode: true } },
        },
      });
      if (!invoice) throw new AppError("Không tìm thấy hóa đơn", 404);
      if (invoice.status !== "PAID") {
        throw new AppError("Chỉ ghi nhận hoàn tiền thuốc cho hóa đơn đã thanh toán", 409, "INVOICE_STATE_CONFLICT");
      }
      const lines = await this.refundableMedicineLines(tx, [id]);
      if (lines.length === 0) {
        throw new AppError("Không có dòng tiền thuốc nào cần hoàn", 409, "NO_REFUNDABLE_MEDICINE");
      }
      const total = lines.reduce((sum, line) => sum + line.amount, 0);
      let collected = 0;
      if (offset) {
        const unpaid = await tx.invoiceSupplement.findMany({ where: { invoiceId: id, status: "UNPAID" }, select: { id: true, supplementCode: true, amount: true } });
        const owed = unpaid.reduce((sum, supplement) => sum + supplement.amount, 0);
        if (unpaid.length === 0 || owed < total) {
          throw new AppError("Khoản còn phải thu không đủ để bù trừ. Hãy trả tiền cho người khám rồi ghi nhận hoàn.", 409, "OFFSET_NOT_AVAILABLE");
        }
        collected = owed - total;
        if (collected !== offset.expectedCollect) {
          throw new AppError("Số tiền vừa thay đổi. Hãy mở lại hộp thoại hoàn tiền để xem số mới.", 409, "INVOICE_STATE_CONFLICT");
        }
        reference = `Bù trừ ${unpaid.map((supplement) => supplement.supplementCode).join(", ")}`;
        await tx.invoiceSupplement.updateMany({
          where: { id: { in: unpaid.map((supplement) => supplement.id) }, status: "UNPAID" },
          data: { status: "PAID", paymentMethod: "CASH", paidAt: new Date(), collectedById: actor.userId },
        });
      } else if (reference && reference === invoice.paymentReference) {
        throw new AppError("Đây là mã giao dịch thanh toán, không phải mã hoàn tiền", 400, "REFUND_REFERENCE_INVALID");
      }
      if (invoice.paymentMethod === "VNPAY" && !reference && lines.some((line) => line.source === "MAIN")) {
        throw new AppError(
          "Cần mã tham chiếu hoàn tiền từ cổng thanh toán trước khi ghi nhận",
          400,
          "REFUND_REFERENCE_REQUIRED",
        );
      }
      const refundedAt = new Date();
      await tx.invoiceItem.updateMany({
        where: { id: { in: lines.filter((line) => line.source === "MAIN").map((line) => line.id) } },
        data: { refundedAt, refundReference: reference },
      });
      await tx.invoiceSupplementItem.updateMany({
        where: { id: { in: lines.filter((line) => line.source === "SUPPLEMENT").map((line) => line.id) } },
        data: { refundedAt, refundReference: reference },
      });
      const refundedAmount = invoice.refundedAmount + total;
      await tx.invoice.update({ where: { id }, data: { refundedAmount } });
      await writeAppointmentLog(tx, {
        appointmentId: invoice.appointmentId,
        action: "INVOICE_CREATED",
        note: offset
          ? `Đã bù trừ ${total.toLocaleString("vi-VN")} đ tiền thuốc cần hoàn, thu thêm ${collected.toLocaleString("vi-VN")} đ tiền mặt`
          : "Đã hoàn tiền thuốc một phần",
        actorId: actor.userId,
      });
      await AuditLogService.record(
        {
          actor: { userId: actor.userId, role: actor.role },
          action: "INVOICE_ADJUSTED",
          targetType: "INVOICE",
          targetId: id,
          ipAddress,
          meta: {
            reason: "MEDICINE_REFUND",
            amount: total,
            lines: lines.map((line) => ({ id: line.id, amount: line.amount, reason: line.reason })),
            refundReference: reference,
            note,
            ...(offset ? { offsetCollected: collected } : {}),
            paymentMethod: invoice.paymentMethod,
          },
        },
        tx,
      );
      await PatientEventNotificationService.createMedicineRefunded(
        {
          userId: invoice.patientId,
          invoiceId: invoice.id,
          invoiceCode: invoice.invoiceCode,
          bookingCode: invoice.appointment.bookingCode,
          finalAmount: total,
          refundedTotal: refundedAmount,
        },
        tx,
      );
      return { total, refundedAmount, lines };
    });
    // Bù trừ cũng là thu xong hóa đơn bổ sung nên đơn có thể vừa đủ điều kiện cấp.
    if (offset) await this.notifyPharmacy(id);
    return result;
  }

  /**
   * Hóa đơn đã "phủ" tiền thuốc của đơn chưa: có hóa đơn đã thanh toán và mọi dòng thuốc sắp cấp đều đã có dòng
   * tiền trên hóa đơn đó hoặc trên hóa đơn bổ sung đã thu. Dùng để chặn cấp thuốc khi chưa thu tiền. billableAmount = 0 (thuốc miễn phí hoặc
   * ngoài danh mục) thì không cần hóa đơn. `excludeItemIds` là các dòng sẽ không cấp (hết hàng, tự mua).
   */
  async medicineCoverage(
    prescriptionId: string,
    excludeItemIds: string[] = [],
    tx?: Prisma.TransactionClient,
  ): Promise<MedicineCoverage> {
    return (await this.medicineCoverages([prescriptionId], excludeItemIds, tx)).get(prescriptionId) ?? NOTHING_TO_COVER;
  }

  /** Như trên cho nhiều đơn; số lần đọc cơ sở dữ liệu không tăng theo số đơn. */
  async medicineCoverages(prescriptionIds: string[], excludeItemIds: string[] = [], tx?: Prisma.TransactionClient) {
    const client = tx ?? prisma;
    const result = new Map<string, MedicineCoverage>();
    if (!prescriptionIds.length) return result;
    const prescriptions = await client.prescription.findMany({
      where: { id: { in: prescriptionIds } },
      select: { id: true, appointmentId: true, items: { orderBy: { sortOrder: "asc" }, select: billableItemSelect } },
    });
    const excluded = new Set(excludeItemIds);
    const billable = prescriptions.flatMap((prescription) => {
      const wanted = prescription.items
        .filter((item) => !excluded.has(item.id) && item.fulfillmentStatus === "PENDING")
        .map((item) => desiredMedicineLine(item))
        .filter((line): line is NonNullable<typeof line> => line !== null);
      const billableAmount = wanted.reduce((sum, line) => sum + line.amount, 0);
      if (billableAmount > 0) return [{ ...prescription, wanted, billableAmount }];
      result.set(prescription.id, NOTHING_TO_COVER);
      return [];
    });
    if (!billable.length) return result;

    const appointmentIds = [...new Set(billable.map((prescription) => prescription.appointmentId))].sort();
    if (tx) {
      // Giữ hóa đơn ổn định cho tới khi cấp thuốc và ghi sổ kho hoàn tất.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "appointmentId" IN (${Prisma.join(appointmentIds)}) ORDER BY "id" FOR UPDATE`);
    }
    const invoices = await client.invoice.findMany({
      where: { appointmentId: { in: appointmentIds } },
      select: {
        appointmentId: true,
        status: true,
        items: { where: { refundedAt: null }, select: { prescriptionItemId: true } },
        supplements: { where: { status: "PAID" }, select: { items: { where: { refundedAt: null }, select: { prescriptionItemId: true } } } },
      },
    });
    const invoiceOf = new Map(invoices.map((invoice) => [invoice.appointmentId, invoice]));
    for (const { id, appointmentId, wanted, billableAmount } of billable) {
      const invoice = invoiceOf.get(appointmentId);
      const linked = new Set(
        invoice
          ? [...invoice.items, ...invoice.supplements.flatMap((supplement) => supplement.items)].map((line) => line.prescriptionItemId).filter(Boolean)
          : [],
      );
      const covered = invoice?.status === "PAID" && wanted.every((line) => linked.has(line.prescriptionItemId));
      result.set(id, { billableAmount, invoiceStatus: invoice?.status ?? null, covered });
    }
    return result;
  }
}

export default new InvoiceMedicineService();
