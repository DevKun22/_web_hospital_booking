import { Prisma } from "../../generated/prisma/client.js";
import { writeAppointmentLog } from "./appointmentLog.service.js";
import type {
  PaymentMethod,
  PaymentProvider,
} from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import OutboxEventService from "./outboxEvent.service.js";
import { getReconciliationConcurrency } from "../config/environment.js";
import { AppError } from "../utils/appError.js";
import { mapWithConcurrency } from "../utils/concurrency.js";
import { CODE_PREFIX, generateDatedCode } from "../utils/datedCode.js";
import {
  assertPaymentProviderAvailable,
  getPaymentProviderAdapter,
  getPaymentProviderCapabilities,
  getVnpayConfigurationStatus,
  parseVerifiedVnpayCallback,
  vnpayFailureStatus,
  queryVnpayTransaction,
} from "./paymentProviders/index.js";
import type { VnpayPaymentOutcome } from "./paymentProviders/index.js";
import { heldOnlinePaymentWhere } from "./invoice.shared.js";
import InvoiceService from "./invoice.service.js";
import StaffNotificationService from "./staffNotification.service.js";
import PatientEventNotificationService from "./patientEventNotification.service.js";
import { generateUniqueCode } from "../utils/uniqueCode.js";
import { logger } from "../observability/logger.js";

// Hạn này cũng gửi cho VNPAY, và là thời gian hóa đơn bị khóa để nơi khác không mở thêm giao dịch.
const PAYMENT_EXPIRES_MINUTES = 10;
// Bấm đúp thì nhận lại chính giao dịch vừa tạo thay vì báo đang khóa.
const PAYMENT_DOUBLE_CLICK_MS = 5 * 1000;
// Chỉ đối soát giao dịch đã treo đủ lâu để Return URL/IPN bình thường kịp tới trước.
const RECONCILE_MIN_AGE_MS = 2 * 60 * 1000;
// Chờ thêm sau hạn thanh toán trước khi kết luận giao dịch hết hạn.
const RECONCILE_EXPIRY_GRACE_MS = 2 * 60 * 1000;
// Giao dịch đã hết hạn vẫn được hỏi lại trong khoảng này, vì tiền thật có thể đến sau hạn.
const RECONCILE_EXPIRED_WINDOW_MS = 24 * 60 * 60 * 1000;
// Giới hạn tần suất gọi VNPAY khi người dùng liên tục tải lại trang kết quả.
const RECONCILE_THROTTLE_MS = 30 * 1000;

type VnpayReconcileOutcome =
  | "PAID"
  | "FAILED"
  | "HELD"
  | "EXPIRED"
  | "PENDING"
  | "UNKNOWN"
  | "SKIPPED";

type CreatePaymentTransactionInput = {
  provider: PaymentProvider;
};

const paymentTransactionSelect = {
  id: true,
  provider: true,
  status: true,
  amount: true,
  transactionCode: true,
  activeKey: true,
  idempotencyKey: true,
  providerOrderId: true,
  paymentUrl: true,
  surplusReason: true,
  rawResponse: true,
  paidAt: true,
  expiredAt: true,
  createdAt: true,
  updatedAt: true,
  invoice: {
    select: {
      id: true,
      invoiceCode: true,
      barcode: true,
      totalAmount: true,
      bhytDiscount: true,
      finalAmount: true,
      insuranceEligibleAmount: true,
      insuranceCoverageRate: true,
      insuranceRouteType: true,
      insuranceNote: true,
      status: true,
      paymentMethod: true,
      paidAt: true,
      appointment: {
        select: {
          id: true,
          bookingCode: true,
          patientName: true,
          patientPhone: true,
        },
      },
    },
  },
} satisfies Prisma.PaymentTransactionSelect;

const providerTransactionSelect = {
  id: true,
  idempotencyKey: true,
  status: true,
  amount: true,
  transactionCode: true,
  invoiceId: true,
  invoice: {
    select: {
      id: true,
      invoiceCode: true,
      status: true,
      finalAmount: true,
      patientId: true,
      appointment: { select: { id: true, bookingCode: true } },
    },
  },
} satisfies Prisma.PaymentTransactionSelect;

class PaymentService {
  async createForInvoice(
    invoiceId: string,
    input: CreatePaymentTransactionInput,
    patientId: string,
    idempotencyKey?: string,
    ipAddress?: string,
  ) {
    assertPaymentProviderAvailable(input.provider);
    // Only one externally payable transaction may remain active for an
    // invoice, even when more providers are added later.
    const activeKey = `invoice:${invoiceId}`;
    const now = new Date();
    let reservation;
    try {
      reservation = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`,
        );
        const invoice = await tx.invoice.findFirst({
          where: { id: invoiceId, patientId },
          select: {
            id: true,
            invoiceCode: true,
            finalAmount: true,
            status: true,
          },
        });

        if (!invoice) {
          throw new AppError("Không tìm thấy hóa đơn", 404);
        }

        if (invoice.status !== "UNPAID") {
          throw new AppError(
            "Chỉ có thể tạo thanh toán online cho hóa đơn chưa thanh toán",
            400,
          );
        }

        if (invoice.finalAmount <= 0) {
          throw new AppError("Số tiền thanh toán không hợp lệ", 400);
        }

        await tx.paymentTransaction.updateMany({
          where: {
            activeKey,
            status: "PENDING",
            expiredAt: { lte: now },
          },
          data: { status: "EXPIRED", activeKey: null },
        });

        if (idempotencyKey) {
          const existingAttempt = await tx.paymentTransaction.findUnique({
            where: { idempotencyKey },
            select: {
              id: true,
              invoiceId: true,
              provider: true,
              transactionCode: true,
              expiredAt: true,
              invoice: { select: { patientId: true } },
            },
          });

          if (existingAttempt) {
            if (
              existingAttempt.invoiceId !== invoiceId ||
              existingAttempt.provider !== input.provider ||
              existingAttempt.invoice.patientId !== patientId
            ) {
              throw new AppError(
                "Idempotency-Key đã được dùng cho yêu cầu khác",
                409,
                "PAYMENT_IDEMPOTENCY_CONFLICT",
              );
            }

            return {
              id: existingAttempt.id,
              isCreator: false,
              invoice,
              transactionCode: existingAttempt.transactionCode,
              expiredAt: existingAttempt.expiredAt,
            };
          }
        }

        const held = await tx.paymentTransaction.count({ where: { invoiceId, ...heldOnlinePaymentWhere(now) } });
        if (held > 0) {
          throw new AppError(
            "Ngân hàng có thể đã trừ tiền cho hóa đơn này và VNPay đang kiểm tra giao dịch. Vui lòng chưa thanh toán lại; cần gấp hãy liên hệ quầy thu ngân.",
            409,
            "ONLINE_PAYMENT_PENDING",
          );
        }

        // Trang của cổng đang mở ở nơi khác vẫn trả tiền được và ta không đóng nó từ xa được, nên không cấp mã thứ hai
        // cho tới khi giao dịch đó xong, bị hủy hoặc hết hạn (cổng cũng ngừng nhận tiền đúng lúc đó).
        const open = await tx.paymentTransaction.findUnique({
          where: { activeKey },
          select: { createdAt: true, expiredAt: true },
        });
        if (open && now.getTime() - open.createdAt.getTime() > PAYMENT_DOUBLE_CLICK_MS) {
          const retryAfterSeconds = Math.max(1, Math.ceil((open.expiredAt.getTime() - now.getTime()) / 1000));
          throw new AppError(
            `Hóa đơn đang có một giao dịch thanh toán mở. Hãy trả hoặc bấm Hủy ở trang VNPay đó, hoặc thử lại sau ${Math.ceil(retryAfterSeconds / 60)} phút.`,
            409,
            "ONLINE_PAYMENT_OPEN",
            { retryAfterSeconds },
          );
        }

        const transactionCode = await this.generateUniqueTransactionCode(tx);
        const expiredAt = new Date(
          Date.now() + PAYMENT_EXPIRES_MINUTES * 60 * 1000,
        );
        const transaction = await tx.paymentTransaction.upsert({
          where: { activeKey },
          update: {},
          create: {
            invoiceId: invoice.id,
            provider: input.provider,
            amount: invoice.finalAmount,
            transactionCode,
            activeKey,
            idempotencyKey,
            expiredAt,
          },
          select: {
            id: true,
            transactionCode: true,
          },
        });

        return {
          id: transaction.id,
          isCreator: transaction.transactionCode === transactionCode,
          invoice,
          transactionCode: transaction.transactionCode,
          expiredAt,
        };
      });
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;

      const racedReservation = await prisma.paymentTransaction.findFirst({
        where: {
          activeKey,
          invoice: { patientId },
        },
        select: { id: true },
      });
      if (racedReservation) {
        return this.getById(racedReservation.id, patientId);
      }

      if (idempotencyKey) {
        const idempotencyOwner = await prisma.paymentTransaction.findUnique({
          where: { idempotencyKey },
          select: { invoiceId: true, provider: true },
        });
        if (idempotencyOwner) {
          throw new AppError(
            "Idempotency-Key đã được dùng cho yêu cầu khác",
            409,
            "PAYMENT_IDEMPOTENCY_CONFLICT",
          );
        }
      }

      throw error;
    }

    if (!reservation.isCreator) {
      return this.getById(reservation.id, patientId);
    }

    try {
      const adapter = getPaymentProviderAdapter(input.provider);
      const providerResult = await adapter.createPayment({
        provider: input.provider,
        transactionCode: reservation.transactionCode,
        invoiceId: reservation.invoice.id,
        invoiceCode: reservation.invoice.invoiceCode,
        amount: reservation.invoice.finalAmount,
        orderInfo: `Thanh toán hóa đơn ${reservation.invoice.invoiceCode}`,
        expiredAt: reservation.expiredAt,
        ipAddress,
      });

      await prisma.paymentTransaction.updateMany({
        where: {
          id: reservation.id,
          status: "PENDING",
          activeKey,
        },
        data: {
          providerOrderId: providerResult.providerOrderId,
          paymentUrl: providerResult.paymentUrl,
          rawRequest: providerResult.rawRequest,
          rawResponse: providerResult.rawResponse,
        },
      });
    } catch (error) {
      await prisma.paymentTransaction.updateMany({
        where: { id: reservation.id, status: "PENDING", activeKey },
        data: {
          status: "FAILED",
          activeKey: null,
          rawResponse: {
            error:
              error instanceof Error
                ? error.message.slice(0, 500)
                : "Provider request failed",
          },
        },
      });
      throw error;
    }

    return this.getById(reservation.id, patientId);
  }

  getCapabilities() {
    return getPaymentProviderCapabilities();
  }

  // Dùng chung cho Return URL và IPN của VNPAY. Chữ ký đã được xác thực
  // trong parseVerifiedVnpayCallback trước khi chạm vào dữ liệu.
  async handleVnpayCallback(query: Record<string, unknown>) {
    const callback = parseVerifiedVnpayCallback(query);
    const transaction = await prisma.paymentTransaction.findFirst({
      where: { transactionCode: callback.txnRef, provider: "VNPAY" },
      select: providerTransactionSelect,
    });
    if (!transaction) {
      throw new AppError(
        "Không tìm thấy giao dịch VNPAY",
        404,
        "VNPAY_TRANSACTION_NOT_FOUND",
      );
    }
    // So với số tiền của chính giao dịch; hóa đơn đã đổi thì applyProviderOutcome vẫn giữ lại dấu vết khoản tiền.
    if (callback.amount !== transaction.amount) {
      throw new AppError(
        "Số tiền VNPAY không khớp hóa đơn",
        400,
        "VNPAY_AMOUNT_MISMATCH",
      );
    }

    const { transaction: result, unapplied } = await this.applyProviderOutcome({
      transaction,
      outcome: callback.outcome,
      failureStatus: vnpayFailureStatus(callback.responseCode),
      amount: callback.amount,
      providerReference: callback.transactionNo ?? callback.txnRef,
      paymentMethod: "VNPAY",
      providerLabel: "VNPAY",
      safeResponse: {
        provider: "VNPAY",
        txnRef: callback.txnRef,
        amount: callback.amount,
        responseCode: callback.responseCode,
        transactionStatus: callback.transactionStatus,
        transactionNo: callback.transactionNo,
        bankCode: callback.bankCode,
        payDate: callback.payDate,
      },
    });
    // VNPAY phân biệt lần xác nhận đầu (00) với lần báo lại một đơn đã chốt (02).
    // EXPIRED chưa phải trạng thái chốt vì tiền thật có thể đến muộn.
    // Thất bại rồi mới báo thành công là tin mới (tiền đã về), không phải báo lại.
    const alreadyConfirmed =
      transaction.status === "SUCCESS" ||
      (callback.outcome === "FAILED" && ["FAILED", "CANCELLED"].includes(transaction.status));
    // Khoản không ghi được vào hóa đơn cũng báo "đã xác nhận" để VNPAY không gửi lại.
    return {
      transaction: result,
      callback,
      alreadyConfirmed: alreadyConfirmed || unapplied,
      invoiceId: transaction.invoiceId,
      // App đặt khóa chống trùng bắt đầu bằng "mobile:", nhờ đó trang kết quả biết nên dẫn về app hay web.
      startedInApp: transaction.idempotencyKey?.startsWith("mobile:") ?? false,
    };
  }

  // Áp kết quả đã xác thực từ cổng thanh toán vào giao dịch + hóa đơn.
  // Idempotent: gọi lại nhiều lần (IPN retry, người dùng tải lại Return URL)
  // chỉ ghi nhận thanh toán đúng một lần.
  private async applyProviderOutcome(input: {
    transaction: Prisma.PaymentTransactionGetPayload<{
      select: typeof providerTransactionSelect;
    }>;
    outcome: VnpayPaymentOutcome;
    // Trạng thái cuối khi outcome là FAILED; mặc định FAILED, khách hủy tại cổng thì CANCELLED.
    failureStatus?: "FAILED" | "CANCELLED";
    amount: number;
    providerReference: string;
    paymentMethod: PaymentMethod;
    providerLabel: string;
    safeResponse: Prisma.InputJsonObject;
  }) {
    const { transaction, safeResponse } = input;
    const done = async (unapplied = false) => ({
      transaction: await this.getById(transaction.id, transaction.invoice.patientId),
      unapplied,
    });
    const notifyStaff = (title: string, body: string, key: string) =>
      StaffNotificationService.notifyRoles(["ADMIN", "STAFF"], {
        type: "SYSTEM_ANNOUNCEMENT",
        title,
        body,
        entityType: "INVOICE",
        entityId: transaction.invoice.id,
        eventKey: `invoice:${transaction.invoice.id}:${key}:${transaction.id}`,
      });

    if (input.outcome === "HELD") {
      // Chưa chốt: giữ trạng thái và gắn cờ để không ai thu lần hai cho tới khi VNPAY có kết luận.
      const flagged = await prisma.paymentTransaction.updateMany({
        where: { id: transaction.id, status: { not: "SUCCESS" } },
        data: { rawResponse: { ...safeResponse, held: true } },
      });
      if (flagged.count === 1) {
        await notifyStaff(
          "Giao dịch bị giữ để kiểm tra",
          `Ngân hàng có thể đã trừ tiền cho hóa đơn ${transaction.invoice.invoiceCode} nhưng ${input.providerLabel} chưa xác nhận (giao dịch ${transaction.transactionCode}). Vui lòng kiểm tra trên cổng thanh toán trước khi thu lại.`,
          "payment-held",
        );
      }
      return done();
    }

    if (input.outcome === "FAILED") {
      // EXPIRED cũng chốt được: cổng đã báo rõ thất bại thì giao dịch không còn chờ tiền muộn nữa.
      if (transaction.status === "PENDING" || transaction.status === "EXPIRED") {
        await prisma.paymentTransaction.updateMany({
          where: { id: transaction.id, status: { in: ["PENDING", "EXPIRED"] } },
          data: {
            status: input.failureStatus ?? "FAILED",
            activeKey: null,
            rawResponse: safeResponse,
          },
        });
      }
      return done();
    }

    if (transaction.status === "SUCCESS") {
      return done();
    }
    // Kết quả thành công đã ký luôn được nhận, kể cả khi trước đó ghi thất bại, hủy hay hết hạn: tiền thật đã về.
    const paidAt = new Date();
    const settlement = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${transaction.invoice.id} FOR UPDATE`,
      );
      const claimed = await tx.paymentTransaction.updateMany({
        where: {
          id: transaction.id,
          status: { not: "SUCCESS" },
          amount: input.amount,
        },
        data: {
          status: "SUCCESS",
          activeKey: null,
          paidAt,
          providerOrderId: input.providerReference,
          rawResponse: safeResponse,
        },
      });
      if (claimed.count !== 1) return { medicineSync: null, unappliedTo: null };

      const invoiceUpdated = await tx.invoice.updateMany({
        where: {
          id: transaction.invoice.id,
          status: "UNPAID",
          finalAmount: input.amount,
        },
        data: {
          status: "PAID",
          paymentMethod: input.paymentMethod,
          paymentReference: input.providerReference,
          paidAt,
        },
      });
      if (invoiceUpdated.count !== 1) {
        const currentInvoice = await tx.invoice.findUniqueOrThrow({
          where: { id: transaction.invoice.id },
          select: { status: true },
        });
        // Hóa đơn đã thu bằng giao dịch khác (trả hai lần), hoặc đã hủy, đã hoàn, đã đổi số tiền. Giữ giao dịch ở SUCCESS
        // vì cổng đã nhận tiền, đánh dấu khoản thừa để nhân sự hoàn riêng và báo cho người khám.
        const duplicate = currentInvoice.status === "PAID";
        await tx.paymentTransaction.update({
          where: { id: transaction.id },
          data: { surplusReason: duplicate ? "DUPLICATE" : "UNAPPLIED" },
        });
        await PatientEventNotificationService.createSurplusReceived(
          {
            userId: transaction.invoice.patientId,
            invoiceId: transaction.invoice.id,
            invoiceCode: transaction.invoice.invoiceCode,
            bookingCode: transaction.invoice.appointment.bookingCode,
            finalAmount: input.amount,
            paymentId: transaction.id,
            duplicate,
          },
          tx,
        );
        await writeAppointmentLog(tx, {
          appointmentId: transaction.invoice.appointment.id,
          action: duplicate ? "PAYMENT_DUPLICATE" : "PAYMENT_UNAPPLIED",
          note: `${input.providerLabel} nhận ${duplicate ? "khoản thanh toán thứ hai cho hóa đơn đã thanh toán" : "tiền cho hóa đơn không còn chờ thanh toán"} · giao dịch ${transaction.transactionCode} · ${input.providerReference}. Cần hoàn khoản này.`,
        });
        return { medicineSync: null, unappliedTo: duplicate ? ("PAID" as const) : ("OTHER" as const) };
      }

      await writeAppointmentLog(tx, {
        appointmentId: transaction.invoice.appointment.id,
        action: "PAYMENT_RECORDED",
        note: `${input.providerLabel} xác nhận thanh toán · ${input.providerReference}`,
      });

      await PatientEventNotificationService.createPaymentSucceeded(
          {
            userId: transaction.invoice.patientId,
            invoiceId: transaction.invoice.id,
            invoiceCode: transaction.invoice.invoiceCode,
            bookingCode: transaction.invoice.appointment.bookingCode,
            finalAmount: transaction.invoice.finalAmount,
          },
          tx,
        );
      const medicineSync = await OutboxEventService.enqueueMedicineSync({
        target: "APPOINTMENT", targetId: transaction.invoice.appointment.id,
        dedupeKey: `invoice:${transaction.invoice.id}:paid:medicine-sync`,
      }, tx);
      return { medicineSync, unappliedTo: null };
    });

    if (settlement.unappliedTo) {
      const duplicate = settlement.unappliedTo === "PAID";
      await notifyStaff(
        duplicate ? "Hóa đơn bị thanh toán trùng" : "Nhận tiền cho hóa đơn không còn chờ thanh toán",
        `${input.providerLabel} nhận ${duplicate ? "thêm khoản thứ hai" : "tiền"} cho hóa đơn ${transaction.invoice.invoiceCode} (giao dịch ${transaction.transactionCode}). Vui lòng hoàn khoản này cho người khám.`,
        duplicate ? "duplicate-payment" : "unapplied-payment",
      );
    }
    if (settlement.medicineSync) InvoiceService.afterPaid(transaction.invoice.appointment.id, settlement.medicineSync.id);
    return done(settlement.unappliedTo !== null);
  }

  private readonly lastVnpayQueryAt = new Map<string, number>();

  // Đối soát một giao dịch VNPAY còn PENDING bằng API querydr. Dùng khi Return URL và
  // IPN đều không tới (ví dụ máy chủ đang ngủ). Kết quả đi qua cùng hàm áp dụng
  // idempotent như callback nên không thể ghi nhận thanh toán hai lần.
  async reconcileVnpayTransaction(
    transactionId: string,
    now = new Date(),
  ): Promise<{ outcome: VnpayReconcileOutcome }> {
    const transaction = await prisma.paymentTransaction.findUnique({
      where: { id: transactionId },
      select: {
        ...providerTransactionSelect,
        provider: true,
        expiredAt: true,
        rawRequest: true,
      },
    });
    if (
      !transaction ||
      transaction.provider !== "VNPAY" ||
      !["PENDING", "EXPIRED"].includes(transaction.status)
    ) {
      return { outcome: "SKIPPED" };
    }

    const request = transaction.rawRequest as Record<string, unknown> | null;
    const transactionDate =
      typeof request?.vnp_CreateDate === "string" ? request.vnp_CreateDate : null;
    if (!transactionDate) return { outcome: "UNKNOWN" };

    const query = await queryVnpayTransaction({
      txnRef: transaction.transactionCode,
      transactionDate,
    });

    if (query.outcome === "PAID" || query.outcome === "FAILED" || query.outcome === "HELD") {
      if (query.amount !== transaction.amount) {
        throw new AppError(
          "Số tiền VNPAY không khớp hóa đơn",
          400,
          "VNPAY_AMOUNT_MISMATCH",
        );
      }
      await this.applyProviderOutcome({
        transaction,
        outcome: query.outcome,
        amount: query.amount,
        providerReference: query.transactionNo ?? transaction.transactionCode,
        paymentMethod: "VNPAY",
        providerLabel: "VNPAY",
        safeResponse: {
          provider: "VNPAY",
          source: "QUERYDR",
          txnRef: transaction.transactionCode,
          amount: query.amount,
          responseCode: query.responseCode,
          transactionStatus: query.transactionStatus,
          transactionNo: query.transactionNo,
          bankCode: query.bankCode,
          payDate: query.payDate,
        },
      });
      return { outcome: query.outcome };
    }

    if (query.outcome === "NOT_FOUND" || query.outcome === "PENDING") {
      const expired =
        now.getTime() >= transaction.expiredAt.getTime() + RECONCILE_EXPIRY_GRACE_MS;
      if (!expired) return { outcome: "PENDING" };
      const result = await prisma.paymentTransaction.updateMany({
        where: { id: transaction.id, status: { in: ["PENDING", "EXPIRED"] } },
        // Ghi lại câu trả lời của cổng: giao dịch hết hạn đã hỏi xong thì không hỏi nữa.
        data: {
          status: "EXPIRED",
          activeKey: null,
          rawResponse: { provider: "VNPAY", source: "QUERYDR", responseCode: query.responseCode, transactionStatus: query.transactionStatus },
        },
      });
      return { outcome: result.count === 1 ? "EXPIRED" : "SKIPPED" };
    }

    return { outcome: "UNKNOWN" };
  }

  // Quét giao dịch VNPAY chưa có kết quả: còn chờ, hoặc đã hết hạn mà cổng chưa từng trả lời; mỗi giao dịch lỗi không cản các giao dịch khác.
  async reconcilePendingVnpay(options: { limit?: number; now?: Date } = {}) {
    const summary = {
      scanned: 0,
      paid: 0,
      failed: 0,
      expired: 0,
      pending: 0,
      errors: 0,
    };
    const vnpay = getVnpayConfigurationStatus();
    if (!vnpay.enabled || !vnpay.configured) return summary;

    const now = options.now ?? new Date();
    const candidates = await prisma.paymentTransaction.findMany({
      where: {
        provider: "VNPAY",
        createdAt: { lte: new Date(now.getTime() - RECONCILE_MIN_AGE_MS) },
        OR: [
          { status: "PENDING" },
          {
            status: "EXPIRED",
            expiredAt: {
              gt: new Date(now.getTime() - RECONCILE_EXPIRED_WINDOW_MS),
              lte: new Date(now.getTime() - RECONCILE_EXPIRY_GRACE_MS),
            },
            // "REDIRECT" là giá trị lúc mới tạo link, tức cổng chưa trả lời gì.
            OR: [
              { rawResponse: { path: ["mode"], equals: "REDIRECT" } },
              { rawResponse: { path: ["held"], equals: true } },
            ],
          },
        ],
      },
      orderBy: { createdAt: "asc" },
      take: options.limit ?? 50,
      select: { id: true },
    });

    const results = await mapWithConcurrency(
      candidates,
      getReconciliationConcurrency(),
      async (candidate) => {
        try {
          const { outcome } = await this.reconcileVnpayTransaction(candidate.id, now);
          return { outcome, error: false };
        } catch (error) {
          logger.error(
            "[PAYMENT_RECONCILIATION]",
            candidate.id,
            error instanceof AppError ? `${error.code ?? "ERROR"}: ${error.message}` : error,
          );
          return { outcome: "UNKNOWN" as const, error: true };
        }
      },
    );

    summary.scanned = results.length;
    for (const { outcome, error } of results) {
      if (error) {
        summary.errors += 1;
      } else {
        if (outcome === "PAID") summary.paid += 1;
        else if (outcome === "FAILED") summary.failed += 1;
        else if (outcome === "EXPIRED") summary.expired += 1;
        else summary.pending += 1;
      }
    }
    return summary;
  }

  // Như getById nhưng nếu giao dịch VNPAY còn PENDING quá lâu thì đối soát ngay, để người
  // dùng mở lại trang kết quả là thấy trạng thái đúng mà không chờ lần quét định kỳ.
  async getByIdWithReconciliation(id: string, patientId: string) {
    const transaction = await this.getById(id, patientId);
    const vnpay = getVnpayConfigurationStatus();
    const lastQuery = this.lastVnpayQueryAt.get(id) ?? 0;
    if (
      transaction.provider !== "VNPAY" ||
      transaction.status !== "PENDING" ||
      !vnpay.enabled ||
      !vnpay.configured ||
      Date.now() - transaction.createdAt.getTime() < RECONCILE_MIN_AGE_MS ||
      Date.now() - lastQuery < RECONCILE_THROTTLE_MS
    ) {
      return transaction;
    }
    this.lastVnpayQueryAt.set(id, Date.now());
    try {
      await this.reconcileVnpayTransaction(id);
    } catch (error) {
      // Đối soát chỉ là tối ưu: lỗi mạng tới VNPAY không được làm hỏng việc xem giao dịch.
      logger.error(
        "[PAYMENT_RECONCILIATION]",
        id,
        error instanceof AppError ? `${error.code ?? "ERROR"}: ${error.message}` : error,
      );
    }
    return this.getById(id, patientId);
  }

  async getById(id: string, patientId: string) {
    let transaction = await prisma.paymentTransaction.findFirst({
      where: { id, invoice: { patientId } },
      select: paymentTransactionSelect,
    });

    if (!transaction) {
      throw new AppError("Không tìm thấy giao dịch thanh toán", 404);
    }

    if (
      transaction.status === "PENDING" &&
      transaction.expiredAt.getTime() <= Date.now()
    ) {
      const expired = await prisma.paymentTransaction.updateMany({
        where: {
          id: transaction.id,
          status: "PENDING",
          expiredAt: { lte: new Date() },
        },
        data: { status: "EXPIRED", activeKey: null },
      });
      if (expired.count === 1) {
        transaction = await prisma.paymentTransaction.findUniqueOrThrow({
          where: { id: transaction.id },
          select: paymentTransactionSelect,
        });
      }
    }

    return transaction;
  }

  private generateUniqueTransactionCode(tx: Prisma.TransactionClient) {
    return generateUniqueCode(
      () => generateDatedCode(CODE_PREFIX.payment),
      async (transactionCode) => Boolean(await tx.paymentTransaction.findUnique({ where: { transactionCode }, select: { id: true } })),
      "Không thể tạo mã giao dịch thanh toán",
    );
  }
}

export default new PaymentService();
