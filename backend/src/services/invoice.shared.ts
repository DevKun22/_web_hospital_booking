import type { Prisma } from "../../generated/prisma/client.js";
import type { PaymentMethod } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { formatVnd } from "../utils/prescriptionState.js";

// Phần dùng chung của hóa đơn: nhập thu tiền, các khối `select` và kiểu người thao tác, để InvoiceService (hóa đơn chính)
// và InvoiceMedicineService (tiền thuốc, hóa đơn bổ sung, hoàn tiền thuốc) cùng dùng mà không import vòng.

export type InvoiceActor = { userId: string; role: string };

// Cửa sổ chờ tiền VNPAY đến muộn sau khi giao dịch hết hạn. Trong cửa sổ này giao dịch EXPIRED vẫn chặn thu tại quầy,
// điều chỉnh và hủy hóa đơn vì IPN thành công có thể còn về. Hết cửa sổ thì khách coi như đã bỏ ngang: quầy thu được; nếu
// tiền vẫn về sau đó, thanh toán thứ hai được gắn cờ trùng để hoàn lại (xem PaymentService).
export const ONLINE_PAYMENT_LATE_WINDOW_MS = 60 * 60 * 1000;

// Giao dịch ngân hàng đã trừ tiền nhưng VNPAY còn giữ để kiểm tra: chờ kết luận trong một ngày rồi mới cho thu lại.
const HELD_PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

export const heldOnlinePaymentWhere = (now = new Date()): Prisma.PaymentTransactionWhereInput => ({
  status: { not: "SUCCESS" },
  expiredAt: { gt: new Date(now.getTime() - HELD_PAYMENT_WINDOW_MS) },
  rawResponse: { path: ["held"], equals: true },
});

/** Cùng quy tắc với heldOnlinePaymentWhere, dùng khi đã có sẵn giao dịch: báo cho người khám thay vì mời trả lại. */
export const isHeldOnlinePayment = (
  payment: { status: string; expiredAt: Date; rawResponse: unknown },
  now = new Date(),
) =>
  payment.status !== "SUCCESS" &&
  payment.expiredAt.getTime() > now.getTime() - HELD_PAYMENT_WINDOW_MS &&
  (payment.rawResponse as { held?: unknown } | null)?.held === true;

/**
 * Giao dịch online còn dở của một hóa đơn: đang chờ kết quả trong hạn, hoặc đang bị giữ để kiểm tra (ưu tiên, vì lúc đó
 * không được mời trả lại). Web và app cùng đọc kết quả này nên đổi máy hay tải lại trang vẫn thấy như nhau.
 */
export const findOngoingOnlinePayment = async (invoiceId: string, now = new Date()) => {
  const rows = await prisma.paymentTransaction.findMany({
    where: { invoiceId, OR: [{ status: "PENDING", expiredAt: { gt: now } }, heldOnlinePaymentWhere(now)] },
    orderBy: { createdAt: "desc" },
    select: { id: true, provider: true, status: true, amount: true, transactionCode: true, expiredAt: true, rawResponse: true },
  });
  const [latest] = rows
    .map(({ rawResponse, ...payment }) => ({ ...payment, underReview: isHeldOnlinePayment({ ...payment, rawResponse }, now) }))
    .sort((a, b) => Number(b.underReview) - Number(a.underReview));
  return latest ?? null;
};

export const blockingOnlinePaymentWhere = (now = new Date()): Prisma.PaymentTransactionWhereInput => ({
  OR: [
    { status: "PENDING" },
    {
      status: "EXPIRED",
      provider: "VNPAY",
      expiredAt: { gt: new Date(now.getTime() - ONLINE_PAYMENT_LATE_WINDOW_MS) },
    },
    heldOnlinePaymentWhere(now),
  ],
});

export type PayInvoiceInput = {
  paymentMethod: PaymentMethod;
  paymentReference?: string | null;
};

// Tiền thuốc tính từ lúc phát hành đơn (theo số lượng kê, giá bán chụp lại vào dòng hóa đơn) và theo số lượng
// thực cấp khi đã cấp. Thuốc ngoài danh mục, người khám tự mua, hết hàng hoặc giá 0 thì không tính tiền.
// Quy tắc nằm ở utils/medicineBilling.ts.
export const billableItemSelect = {
  id: true,
  medicineName: true,
  unit: true,
  quantity: true,
  dispensedQuantity: true,
  fulfillmentStatus: true,
  medicineId: true,
  medicine: { select: { unitPrice: true } },
} as const;

type RefundRequestFields = { status: string; finalAmount: number; refundRequestId: string | null; refundAttemptedAt: Date | null };

/**
 * Yêu cầu hoàn toàn bộ đã gửi VNPay nhưng chưa có kết quả cuối. Quầy, người khám và trợ lý Kun đều đọc từ đây, không
 * thấy mã yêu cầu. Đang ở trạng thái này thì không hoàn tiền thuốc riêng, tránh trả hai lần.
 */
export const withRefundInProgress = <T extends RefundRequestFields>({ refundRequestId, refundAttemptedAt, ...invoice }: T) => ({
  ...invoice,
  refundInProgress:
    invoice.status === "PAID" && refundRequestId
      ? {
          amount: invoice.finalAmount,
          requestedAt: refundAttemptedAt,
          note: "Yêu cầu hoàn tiền đã gửi qua VNPay, cơ sở khám đang chờ kết quả. Hoàn xong, bạn sẽ nhận được thông báo.",
        }
      : null,
});

/** Đủ để biết một khoản trả thừa đang chờ hoàn, đang chờ VNPAY hay đã hoàn. */
const surplusFields = {
  surplusReason: true,
  refundMethod: true,
  refundReference: true,
  refundAttemptedAt: true,
  refundedAt: true,
} as const;

/** Khoản thừa của một hóa đơn cho phía người khám; lấy hết, không giới hạn số giao dịch như màn nhân viên. */
export const surplusPaymentsArgs = {
  where: { surplusReason: { not: null } },
  orderBy: { createdAt: "asc" },
  select: { id: true, transactionCode: true, amount: true, ...surplusFields },
} satisfies Prisma.Invoice$paymentTransactionsArgs;

type SurplusRow = Prisma.PaymentTransactionGetPayload<typeof surplusPaymentsArgs>;

/** Lời báo cho người khám về một khoản trả thừa. Web, app và Kun dùng chung, không tự đặt câu. */
export const describeSurplus = (row: SurplusRow) => {
  const duplicate = row.surplusReason === "DUPLICATE";
  const amount = formatVnd(row.amount);
  const base = { id: row.id, transactionCode: row.transactionCode, amount: row.amount, refundedAt: row.refundedAt };
  if (row.refundedAt) {
    return {
      ...base,
      state: "REFUNDED" as const,
      title: duplicate ? "Đã hoàn khoản trả trùng" : "Đã hoàn khoản chưa khớp hóa đơn",
      note: `${amount}, ${row.refundMethod === "VNPAY" ? "hoàn qua VNPay" : "trả tại cơ sở khám"}. Mã hoàn tiền ${row.refundReference ?? "chưa ghi"}.`,
    };
  }
  return {
    ...base,
    state: row.refundAttemptedAt ? ("PROCESSING" as const) : ("WAITING" as const),
    title: duplicate ? "Bạn đã trả hai lần" : "Có khoản tiền chưa khớp hóa đơn",
    note: row.refundAttemptedAt
      ? `Yêu cầu hoàn ${amount} đã gửi qua VNPay, cơ sở khám đang chờ kết quả.`
      : `Cơ sở khám sẽ hoàn lại ${amount}.${duplicate ? " Bạn không cần trả thêm." : ""}`,
  };
};

export const invoiceSelect = {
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
  paymentReference: true,
  paidAt: true,
  refundReason: true,
  refundReference: true,
  refundedAt: true,
  refundedAmount: true,
  refundRequestId: true,
  refundAttemptedAt: true,
  createdAt: true,
  updatedAt: true,
  items: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      type: true,
      description: true,
      quantity: true,
      unitPrice: true,
      amount: true,
      sortOrder: true,
      refundedAt: true,
      prescriptionItemId: true,
    },
  },
  supplements: {
    where: { status: { not: "CANCELLED" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      supplementCode: true,
      amount: true,
      status: true,
      paymentMethod: true,
      paymentReference: true,
      paidAt: true,
      createdAt: true,
      items: { orderBy: { createdAt: "asc" }, select: { id: true, description: true, quantity: true, unitPrice: true, amount: true, refundedAt: true, prescriptionItemId: true } },
    },
  },
  paymentTransactions: {
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      provider: true,
      status: true,
      amount: true,
      transactionCode: true,
      providerOrderId: true,
      ...surplusFields,
      paidAt: true,
      expiredAt: true,
      createdAt: true,
      updatedAt: true,
    },
  },
  patient: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
    },
  },
  appointment: {
    select: {
      id: true,
      bookingCode: true,
      appointmentDate: true,
      startTime: true,
      endTime: true,
      status: true,
      patientName: true,
      patientPhone: true,
      patientEmail: true,
      estimatedPrice: true,
      serviceFee: true,
      bhytDiscount: true,
      finalAmount: true,
      package: {
        select: {
          id: true,
          name: true,
          slug: true,
          isBHYTSupport: true,
        },
      },
      doctor: {
        select: {
          id: true,
          title: true,
          specialization: true,
          user: {
            select: {
              fullName: true,
              avatar: true,
            },
          },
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
} satisfies Prisma.InvoiceSelect;

