import { randomBytes } from "node:crypto";
import { writeAppointmentLog } from "./appointmentLog.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { normalizeOptionalString } from "../utils/text.js";
import AuditLogService from "./auditLog.service.js";
import PatientEventNotificationService from "./patientEventNotification.service.js";
import StaffNotificationService from "./staffNotification.service.js";
import { invoiceSelect, withRefundInProgress } from "./invoice.shared.js";
import { refundVnpayTransaction } from "./paymentProviders/index.js";

// Hoàn tiền toàn phần của hóa đơn (ghi nhận thủ công hoặc qua API VNPAY). Hoàn tiền thuốc một phần nằm ở
// invoiceMedicine.service.ts; lập, thu, hủy hóa đơn nằm ở invoice.service.ts.
type RefundInvoiceInput = {
  refundReason: string;
  refundReference?: string | null;
};

/** Hoàn toàn bộ nghĩa là lần thu không còn giá trị, nên phải xử lý xong khoản bổ sung chưa thu trước. */
const assertNoUnpaidSupplement = async (tx: Prisma.TransactionClient, invoiceId: string) => {
  const unpaid = await tx.invoiceSupplement.aggregate({ where: { invoiceId, status: "UNPAID" }, _sum: { amount: true } });
  if (!unpaid._sum.amount) return;
  throw new AppError(
    `Còn ${unpaid._sum.amount.toLocaleString("vi-VN")} đ tiền thuốc bổ sung chưa thu nên chưa hoàn toàn bộ được. Nếu chỉ trả lại tiền thuốc không được cấp, hãy chọn hoàn tiền thuốc.`,
    409,
    "SUPPLEMENT_UNPAID",
  );
};

// Yêu cầu vừa gửi có thể còn đang chờ VNPAY trả lời, nên chưa cho gỡ.
const REFUND_RELEASE_AFTER_MS = 5 * 60_000;
const assertReleasable = (attemptedAt: Date | null) => {
  if (!attemptedAt || Date.now() - attemptedAt.getTime() >= REFUND_RELEASE_AFTER_MS) return;
  throw new AppError("Yêu cầu vừa được gửi. Hãy đợi 5 phút rồi xem lại trên cổng VNPay.", 409, "REFUND_PENDING_VERIFICATION");
};

const vnpayCreateDate = (rawRequest: unknown) => {
  const value = (rawRequest as Record<string, unknown> | null | undefined)?.vnp_CreateDate;
  return typeof value === "string" ? value : null;
};

type RefundActor = { actorId?: string; role?: string; ipAddress?: string };
type RefundAttempt = { requestId: string; txnRef: string; amount: number; transactionNo: string; transactionDate: string };

class InvoiceRefundService {
  /**
   * Gửi yêu cầu hoàn đã lưu tới VNPAY, dùng chung cho hoàn cả hóa đơn và hoàn khoản trả thừa. Kết quả không xác minh được
   * thì ném lỗi và giữ nguyên mã yêu cầu, không tự thử lại; bị từ chối rõ ràng mới gỡ mã.
   */
  private async sendVnpayRefund(invoiceId: string, attempt: RefundAttempt, reason: string, actor: RefundActor, release: () => Promise<unknown>) {
    const reportOpenRefund = async (
      action: "INVOICE_REFUND_UNVERIFIED" | "INVOICE_REFUND_PROCESSING",
      title: string,
      body: string,
    ) => {
      await AuditLogService.record({
        actor: actor.actorId ? { userId: actor.actorId, role: actor.role ?? "ADMIN" } : null,
        action,
        targetType: "INVOICE",
        targetId: invoiceId,
        ipAddress: actor.ipAddress,
        meta: { requestId: attempt.requestId, transactionCode: attempt.txnRef },
      });
      await StaffNotificationService.notifyRoles(["ADMIN"], {
        type: "SYSTEM_ANNOUNCEMENT",
        title,
        body,
        entityType: "INVOICE",
        entityId: invoiceId,
        eventKey: `invoice:${invoiceId}:refund-open:${attempt.requestId}`,
        excludeUserId: action === "INVOICE_REFUND_UNVERIFIED" ? actor.actorId : undefined,
      });
    };

    let result;
    try {
      result = await refundVnpayTransaction({ ...attempt, createBy: actor.actorId ?? "system", reason, ipAddress: actor.ipAddress });
    } catch (error) {
      await reportOpenRefund(
        "INVOICE_REFUND_UNVERIFIED",
        "Hoàn tiền chưa xác nhận được kết quả",
        "Một yêu cầu hoàn tiền VNPay chưa xác nhận được kết quả. Vui lòng đối soát hóa đơn trước khi thử lại.",
      );
      throw error;
    }

    if (result.outcome === "REJECTED") {
      await release();
      throw new AppError(`${result.message} (mã ${result.responseCode})`, 422, "VNPAY_REFUND_REJECTED");
    }

    // VNPAY mới nhận yêu cầu, tiền chưa về tay người khám: giữ mã yêu cầu, chưa báo "đã hoàn".
    if (result.outcome === "PROCESSING") {
      await reportOpenRefund(
        "INVOICE_REFUND_PROCESSING",
        "VNPay đang xử lý hoàn tiền",
        `VNPay đã nhận yêu cầu hoàn tiền${result.refundTransactionNo ? `, mã hoàn ${result.refundTransactionNo}` : ""}. Khi cổng VNPay báo đã hoàn xong, hãy ghi nhận bằng cách "Đã hoàn trên cổng VNPay".`,
      );
      return { refunded: false as const };
    }
    return { refunded: true as const, reference: result.refundTransactionNo ?? attempt.requestId };
  }

  /** Khóa hóa đơn rồi đọc khoản trả thừa chưa hoàn: mọi thao tác hoàn trên cùng hóa đơn xếp hàng sau nhau. */
  private async lockSurplus(tx: Prisma.TransactionClient, invoiceId: string, paymentId: string) {
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`);
    const payment = await tx.paymentTransaction.findFirst({
      where: { id: paymentId, invoiceId, surplusReason: { not: null } },
      select: {
        id: true, transactionCode: true, amount: true, provider: true, providerOrderId: true, rawRequest: true, surplusReason: true,
        refundedAt: true, refundRequestId: true, refundAttemptedAt: true,
        invoice: { select: { id: true, invoiceCode: true, patientId: true, appointmentId: true, paymentReference: true, appointment: { select: { bookingCode: true } } } },
      },
    });
    if (!payment) throw new AppError("Không tìm thấy khoản trả thừa", 404);
    if (payment.refundedAt) throw new AppError("Khoản này đã được hoàn", 409, "SURPLUS_ALREADY_REFUNDED");
    return payment;
  }

  /** Hoàn riêng khoản trả thừa qua API VNPAY; hóa đơn giữ nguyên trạng thái. */
  async refundSurplusViaVnpay(invoiceId: string, paymentId: string, actor: RefundActor) {
    const attempt = await prisma.$transaction(async (tx) => {
      const payment = await this.lockSurplus(tx, invoiceId, paymentId);
      if (payment.refundRequestId) {
        throw new AppError("Khoản này đã có yêu cầu hoàn gửi VNPay và chưa có kết quả cuối. Hãy kiểm tra trên cổng VNPay rồi ghi nhận.", 409, "REFUND_PENDING_VERIFICATION");
      }
      const transactionDate = vnpayCreateDate(payment.rawRequest);
      if (payment.provider !== "VNPAY" || !payment.providerOrderId || !transactionDate) {
        throw new AppError("Không đủ thông tin giao dịch VNPAY để hoàn tiền tự động", 409, "REFUND_NOT_AUTOMATABLE");
      }
      const requestId = randomBytes(16).toString("hex");
      await tx.paymentTransaction.update({ where: { id: paymentId }, data: { refundRequestId: requestId, refundAttemptedAt: new Date() } });
      return { requestId, txnRef: payment.transactionCode, amount: payment.amount, transactionNo: payment.providerOrderId, transactionDate };
    });
    const sent = await this.sendVnpayRefund(invoiceId, attempt, "Hoan khoan tra thua", actor, () =>
      prisma.paymentTransaction.updateMany({
        where: { id: paymentId, refundRequestId: attempt.requestId },
        data: { refundRequestId: null, refundAttemptedAt: null },
      }),
    );
    if (sent.refunded) await this.recordSurplusRefund(invoiceId, paymentId, { method: "VNPAY", reference: sent.reference }, actor, "VNPAY_API");
  }

  /** Ghi nhận khoản trả thừa đã hoàn, ở cổng VNPAY hoặc trả tại quầy. */
  async recordSurplusRefund(
    invoiceId: string,
    paymentId: string,
    input: { method: "VNPAY" | "CASH"; reference: string },
    actor: RefundActor,
    via: "MANUAL" | "VNPAY_API" = "MANUAL",
  ) {
    await prisma.$transaction(async (tx) => {
      const { invoice, ...payment } = await this.lockSurplus(tx, invoiceId, paymentId);
      // Yêu cầu đang nằm ở VNPAY thì chỉ được ghi kết quả của chính nó; trả thêm tiền mặt là hoàn hai lần.
      if (payment.refundRequestId && input.method !== "VNPAY") {
        throw new AppError("VNPay đang xử lý yêu cầu hoàn khoản này. Hãy gỡ yêu cầu đó trước khi trả bằng cách khác.", 409, "REFUND_PENDING_VERIFICATION");
      }
      const reference = input.reference.trim();
      if (via === "MANUAL" && [payment.providerOrderId, payment.transactionCode, invoice.paymentReference].includes(reference)) {
        throw new AppError("Đây là mã giao dịch thanh toán, không phải mã hoàn tiền", 400, "REFUND_REFERENCE_INVALID");
      }
      await tx.paymentTransaction.update({
        where: { id: paymentId },
        data: { refundedAt: new Date(), refundMethod: input.method, refundReference: reference },
      });
      await AuditLogService.record(
        {
          actor: actor.actorId ? { userId: actor.actorId, role: actor.role ?? "ADMIN" } : null,
          action: "SURPLUS_PAYMENT_REFUNDED",
          targetType: "INVOICE",
          targetId: invoiceId,
          ipAddress: actor.ipAddress,
          meta: { via, amount: payment.amount, transactionCode: payment.transactionCode, method: input.method },
        },
        tx,
      );
      await writeAppointmentLog(tx, {
        appointmentId: invoice.appointmentId,
        action: "PAYMENT_REFUNDED",
        note: `Hoàn ${payment.surplusReason === "DUPLICATE" ? "khoản trả trùng" : "khoản không khớp hóa đơn"} · giao dịch ${payment.transactionCode} · ${reference}`,
        actorId: actor.actorId,
      });
      await PatientEventNotificationService.createSurplusRefunded(
        { userId: invoice.patientId, invoiceId, invoiceCode: invoice.invoiceCode, bookingCode: invoice.appointment.bookingCode, finalAmount: payment.amount, paymentId },
        tx,
      );
    });
  }

  /** Cổng VNPAY cho biết khoản trả thừa không được hoàn: gỡ yêu cầu để hoàn lại cách khác. */
  async releaseSurplusRequest(invoiceId: string, paymentId: string, actor: { userId: string; role: string }, ipAddress?: string) {
    await prisma.$transaction(async (tx) => {
      const payment = await this.lockSurplus(tx, invoiceId, paymentId);
      if (!payment.refundRequestId) throw new AppError("Khoản này không có yêu cầu hoàn nào đang chờ VNPay", 409, "INVOICE_STATE_CONFLICT");
      assertReleasable(payment.refundAttemptedAt);
      await tx.paymentTransaction.update({ where: { id: paymentId }, data: { refundRequestId: null, refundAttemptedAt: null } });
      await AuditLogService.record(
        { actor, action: "INVOICE_REFUND_RELEASED", targetType: "INVOICE", targetId: invoiceId, ipAddress, meta: { requestId: payment.refundRequestId, transactionCode: payment.transactionCode } },
        tx,
      );
    });
  }

  /** Cổng VNPAY cho biết yêu cầu đã gửi không được hoàn: gỡ trạng thái đang chờ để hoàn lại cách khác. */
  async releaseVnpayRequest(id: string, actor: { userId: string; role: string }, ipAddress?: string) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`);
      const invoice = await tx.invoice.findUnique({ where: { id }, select: { status: true, refundRequestId: true, refundAttemptedAt: true } });
      if (!invoice) throw new AppError("Không tìm thấy hóa đơn", 404);
      if (invoice.status !== "PAID" || !invoice.refundRequestId) {
        throw new AppError("Hóa đơn không có yêu cầu hoàn nào đang chờ VNPay", 409, "INVOICE_STATE_CONFLICT");
      }
      assertReleasable(invoice.refundAttemptedAt);
      await tx.invoice.update({ where: { id }, data: { refundRequestId: null, refundAttemptedAt: null } });
      await AuditLogService.record(
        { actor, action: "INVOICE_REFUND_RELEASED", targetType: "INVOICE", targetId: id, ipAddress, meta: { requestId: invoice.refundRequestId } },
        tx,
      );
      return withRefundInProgress(await tx.invoice.findUniqueOrThrow({ where: { id }, select: invoiceSelect }));
    });
  }

  // Hoàn tiền toàn phần qua API VNPAY rồi ghi nhận vào hóa đơn. Hoàn tiền không đảo ngược
  // được nên: (1) mã yêu cầu được lưu và commit TRƯỚC khi gọi VNPAY để một hóa đơn không
  // bao giờ gửi hai yêu cầu; (2) chỉ xóa mã đó khi VNPAY từ chối rõ ràng bằng phản hồi đã
  // xác thực chữ ký; (3) kết quả chưa xác nhận được giữ nguyên mã để người vận hành kiểm
  // tra trên cổng VNPAY rồi ghi nhận thủ công bằng PATCH /:id/refund.
  async refundViaVnpay(
    id: string,
    input: { refundReason: string },
    actorId?: string,
    ipAddress?: string,
    role?: string,
  ) {
    const reason = input.refundReason.trim();
    const attempt = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`);
      const invoice = await tx.invoice.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          finalAmount: true,
          paymentMethod: true,
          paymentReference: true,
          refundedAmount: true,
          refundRequestId: true,
          paymentTransactions: {
            where: { provider: "VNPAY", status: "SUCCESS", surplusReason: null },
            select: {
              transactionCode: true,
              amount: true,
              providerOrderId: true,
              rawRequest: true,
            },
          },
        },
      });
      if (!invoice) throw new AppError("Không tìm thấy hóa đơn", 404);
      if (invoice.status !== "PAID" || invoice.paymentMethod !== "VNPAY") {
        throw new AppError(
          "Chỉ hoàn tiền qua VNPAY cho hóa đơn đã thanh toán bằng VNPAY",
          409,
          "INVOICE_STATE_CONFLICT",
        );
      }
      if (invoice.refundedAmount > 0) {
        throw new AppError(
          "Hóa đơn đã hoàn một phần tiền thuốc nên không hoàn tự động toàn phần qua VNPAY được. Hãy hoàn phần còn lại ở cổng VNPAY rồi ghi nhận thủ công.",
          409,
          "REFUND_PARTIAL_EXISTS",
        );
      }
      if (invoice.refundRequestId) {
        throw new AppError(
          "Hóa đơn đã có yêu cầu hoàn tiền gửi VNPAY và chưa có kết quả cuối. Hãy kiểm tra trên cổng VNPAY rồi ghi nhận thủ công.",
          409,
          "REFUND_PENDING_VERIFICATION",
        );
      }
      await assertNoUnpaidSupplement(tx, id);
      // Đúng giao dịch đã ghi vào hóa đơn; khoản trả thừa có đường hoàn riêng.
      const payment = invoice.paymentTransactions.find((row) => row.providerOrderId === invoice.paymentReference);
      const transactionDate = vnpayCreateDate(payment?.rawRequest);
      if (
        !payment?.providerOrderId ||
        !transactionDate ||
        payment.amount !== invoice.finalAmount ||
        invoice.finalAmount <= 0
      ) {
        throw new AppError(
          "Không đủ thông tin giao dịch VNPAY để hoàn tiền tự động",
          409,
          "REFUND_NOT_AUTOMATABLE",
        );
      }
      const requestId = randomBytes(16).toString("hex");
      await tx.invoice.update({
        where: { id },
        data: { refundRequestId: requestId, refundAttemptedAt: new Date() },
      });
      return {
        requestId,
        txnRef: payment.transactionCode,
        amount: invoice.finalAmount,
        transactionNo: payment.providerOrderId,
        transactionDate,
      };
    });

    const sent = await this.sendVnpayRefund(id, attempt, reason, { actorId, role, ipAddress }, () =>
      prisma.invoice.updateMany({
        where: { id, refundRequestId: attempt.requestId },
        data: { refundRequestId: null, refundAttemptedAt: null },
      }),
    );
    if (!sent.refunded) return withRefundInProgress(await prisma.invoice.findUniqueOrThrow({ where: { id }, select: invoiceSelect }));

    return this.refund(
      id,
      {
        refundReason: reason,
        refundReference: sent.reference,
      },
      actorId,
      { via: "VNPAY_API", role, ipAddress },
    );
  }

  async refund(
    id: string,
    input: RefundInvoiceInput,
    actorId?: string,
    context: { via?: "MANUAL" | "VNPAY_API"; role?: string; ipAddress?: string } = {},
  ) {
    const transition = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`);
      const invoice = await tx.invoice.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          finalAmount: true,
          paymentMethod: true,
          paymentReference: true,
          invoiceCode: true,
          patientId: true,
          appointmentId: true,
          appointment: { select: { bookingCode: true } },
        },
      });
      if (!invoice) throw new AppError("Không tìm thấy hóa đơn", 404);
      if (invoice.status !== "PAID") {
        throw new AppError("Chỉ có thể hoàn tiền hóa đơn đã thanh toán", 409, "INVOICE_STATE_CONFLICT");
      }
      if (invoice.finalAmount <= 0) throw new AppError("Hóa đơn không có số tiền để hoàn", 400);
      const refundReference = normalizeOptionalString(input.refundReference);
      if (invoice.paymentMethod === "VNPAY" && !refundReference) {
        throw new AppError(
          "Cần mã tham chiếu từ cổng thanh toán trước khi ghi nhận hoàn tiền",
          400,
          "REFUND_REFERENCE_REQUIRED",
        );
      }
      // Qua API VNPAY thì tiền đã chạy rồi, chỉ còn ghi sổ; các kiểm tra này dành cho ghi nhận tay.
      if (context.via !== "VNPAY_API") {
        await assertNoUnpaidSupplement(tx, id);
        if (refundReference && refundReference === invoice.paymentReference) {
          throw new AppError("Đây là mã giao dịch thanh toán, không phải mã hoàn tiền", 400, "REFUND_REFERENCE_INVALID");
        }
      }
      const refundedAt = new Date();
      const claimed = await tx.invoice.updateMany({
        where: { id, status: "PAID" },
        data: {
          status: "REFUNDED",
          refundReason: input.refundReason.trim(),
          refundReference,
          refundedAt,
        },
      });
      if (claimed.count !== 1) throw new AppError("Trạng thái hóa đơn đã thay đổi", 409, "INVOICE_STATE_CONFLICT");
      // Tiền thuốc bổ sung đã thu cũng được trả lại cùng lần hoàn toàn bộ.
      const paidSupplementLines = { refundedAt: null, supplement: { invoiceId: id, status: "PAID" as const } };
      const supplementRefund = await tx.invoiceSupplementItem.aggregate({ where: paidSupplementLines, _sum: { amount: true } });
      await tx.invoiceSupplementItem.updateMany({ where: paidSupplementLines, data: { refundedAt, refundReference } });
      await AuditLogService.record(
        {
          actor: actorId ? { userId: actorId, role: context.role ?? "ADMIN" } : null,
          action: "INVOICE_REFUNDED",
          targetType: "INVOICE",
          targetId: id,
          ipAddress: context.ipAddress,
          meta: { via: context.via ?? "MANUAL", amount: invoice.finalAmount, supplementAmount: supplementRefund._sum.amount ?? 0 },
        },
        tx,
      );
      await writeAppointmentLog(tx, {
        appointmentId: invoice.appointmentId,
        action: "PAYMENT_REFUNDED",
        note: `Hoàn tiền: ${input.refundReason.trim()}${refundReference ? ` · ${refundReference}` : ""}`,
        actorId,
      });
      const refundedInvoice = await tx.invoice.findUniqueOrThrow({
        where: { id },
        select: invoiceSelect,
      });
      const notification =
        await PatientEventNotificationService.createPaymentRefunded(
          {
            userId: invoice.patientId,
            invoiceId: invoice.id,
            invoiceCode: invoice.invoiceCode,
            bookingCode: invoice.appointment.bookingCode,
            finalAmount: invoice.finalAmount,
          },
          tx,
        );

      return { refundedInvoice, notificationId: notification.id };
    });

    return transition.refundedInvoice;
  }
}

export default new InvoiceRefundService();
