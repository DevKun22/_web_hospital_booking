"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { RelatedLinks } from "@/components/patient/related-links";
import { DeclineSupplement } from "@/components/patient/decline-supplement";
import { InvoicePayPanel } from "@/components/patient/invoice-pay-panel";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { usePatientInvoice } from "@/features/portal/hooks";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { invoiceNeedsCode } from "@/lib/visit-code";
import { formatMoney, formatShortDate, formatShortDateTime } from "@/lib/format";
import { invoiceStatusDisplay } from "@/lib/patient-status";

const paymentMethodText: Record<string, string> = { CASH: "Tiền mặt", CARD: "Thẻ", BANK_TRANSFER: "Chuyển khoản", VNPAY: "VNPay" };
const refundReasonText = { CANCELLED: "bác sĩ hủy đơn thuốc", OUTSIDE: "bạn tự mua thuốc", OUT_OF_STOCK: "kho hết thuốc" } as const;

export default function InvoiceDetailPage() {
  const id = String(useParams<{ id: string }>().id || "");
  const query = usePatientInvoice(id);
  if (query.isLoading) return <PatientPageLoading label="Đang tải hóa đơn..." />;
  if (query.isError || !query.data) return <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tìm thấy hóa đơn."} onRetry={() => query.refetch()} />;

  const invoice = query.data;
  const status = invoiceStatusDisplay(invoice.status);
  const discount = invoice.bhytDiscount || 0;
  const { appointment } = invoice;
  const meta = [
    appointment.patientName ? `Khám cho ${appointment.patientName}` : null,
    appointment.department.name,
    appointment.appointmentDate ? formatShortDate(appointment.appointmentDate) : null,
  ].filter(Boolean).join(" · ");

  const renderSupplement = (supplement: NonNullable<typeof invoice.supplements>[number]) => (
            <div key={supplement.id} className={`rounded-lg p-4 ${supplement.status === "UNPAID" ? "border-2 border-[var(--public-warning)] bg-[var(--public-surface)]" : "mt-4 border border-[var(--public-border)]"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{supplement.status === "UNPAID" ? "Cần trả thêm tại quầy · " : ""}Tiền thuốc bổ sung {supplement.supplementCode}</h3>
                <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${invoiceStatusDisplay(supplement.status).style}`}>{supplement.status === "UNPAID" ? "Trả tại quầy" : invoiceStatusDisplay(supplement.status).label}</span>
              </div>
              <ul className="mt-2 divide-y divide-[var(--public-divider)]">
                {supplement.items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-4 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block font-semibold">{item.description}</span>
                      <span className="block text-xs text-[var(--public-muted)]">Đơn giá {formatMoney(item.unitPrice)} × {item.quantity}</span>
{refundText(item.id) ? <span className="block text-xs font-semibold text-[var(--public-success)]">{refundText(item.id)}</span> : null}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatMoney(item.amount)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex justify-between gap-3 border-t border-[var(--public-divider)] pt-2 text-sm font-bold">
                <span>{supplement.status === "UNPAID" ? "Cần trả tại quầy" : "Đã thu"}</span>
                <span className="tabular-nums">{formatMoney(supplement.amount)}</span>
              </p>
              {supplement.status === "UNPAID" ? (
                <p className="mt-2 text-sm text-[var(--public-muted)]">Khoản này chưa thanh toán. Nếu lấy thuốc, bạn trả tại quầy. Nếu không lấy, bạn bấm nút bên dưới để bỏ khoản này.</p>
              ) : null}
              {supplement.status === "UNPAID" && invoice.status === "PAID" ? <DeclineSupplement invoiceId={id} supplementId={supplement.id} amount={supplement.amount} /> : null}
            </div>
  );

  const refundLines = invoice.refundLines ?? [];
  // Dòng thuốc không được cấp ghi rõ ngay tại chỗ là đang chờ hoàn hay đã hoàn.
  const refundText = (lineId: string) => {
    const line = refundLines.find((entry) => entry.id === lineId);
    if (!line) return null;
    return line.refundedAt ? `Đã hoàn ngày ${formatShortDate(line.refundedAt)}` : `Chờ hoàn · ${refundReasonText[line.reason ?? "CANCELLED"]}`;
  };
  const isPaid = invoice.status === "PAID";
  const paid = isPaid ? invoice.finalAmount + (invoice.supplements ?? []).filter((item) => item.status === "PAID").reduce((sum, item) => sum + item.amount, 0) : 0;
  const pending = invoice.refundPending ?? 0;
  const returned = invoice.refunded ?? 0;

  return (
    <div className="space-y-5">
      <Link href="/tai-khoan/hoa-don" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--public-text-soft)] hover:text-[var(--public-primary)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Quay lại hóa đơn
      </Link>

      {invoice.refundInProgress ? (
        <section className="rounded-xl border-2 border-[var(--public-success)] bg-[var(--public-surface)] p-5" aria-label="Đang hoàn tiền">
          <h2 className="text-lg font-bold text-[var(--public-success)]">Đang xử lý hoàn {formatMoney(invoice.refundInProgress.amount)}</h2>
          <p className="mt-1 text-sm">{invoice.refundInProgress.note}</p>
          {invoice.refundInProgress.requestedAt ? <p className="mt-1 text-sm text-[var(--public-muted)]">Gửi lúc {formatShortDateTime(invoice.refundInProgress.requestedAt)}</p> : null}
        </section>
      ) : null}
      {pending ? (
        <section className="rounded-xl border-2 border-[var(--public-success)] bg-[var(--public-surface)] p-5" aria-label="Tiền chờ hoàn">
          <h2 className="text-lg font-bold text-[var(--public-success)]">Nhận lại {formatMoney(pending)}</h2>
          <p className="mt-1 text-sm">Đến quầy thu ngân và đọc mã hóa đơn {invoice.invoiceCode}.</p>
        </section>
      ) : null}
      {invoice.surplusPayments?.map((payment) => (
        <section key={payment.id} aria-label={payment.title} className={`rounded-xl border-2 bg-[var(--public-surface)] p-5 ${payment.state === "REFUNDED" ? "border-[var(--public-success)]" : "border-[var(--public-warning)]"}`}>
          <h2 className={`text-lg font-bold ${payment.state === "REFUNDED" ? "text-[var(--public-success)]" : "text-[var(--public-warning)]"}`}>{payment.title}</h2>
          <p className="mt-1 text-sm">{payment.note}</p>
          <p className="mt-1 break-all text-sm text-[var(--public-muted)]">
            Mã giao dịch {payment.transactionCode}{payment.refundedAt ? ` · hoàn lúc ${formatShortDateTime(payment.refundedAt)}` : ""}
          </p>
        </section>
      ))}
      {invoice.supplements?.filter((supplement) => supplement.status === "UNPAID").map(renderSupplement)}

      <header className={`rounded-xl bg-[var(--public-surface)] p-5 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center lg:gap-6 ${isPaid ? "border-2 border-[var(--public-success)]" : "border border-[var(--public-border)]"}`}>
        <div className="min-w-0">
          <p className={`flex items-center gap-1.5 text-sm font-bold ${isPaid ? "text-[var(--public-success)]" : "text-[var(--public-muted)]"}`}>
            {isPaid ? <CircleCheck className="h-5 w-5" aria-hidden="true" /> : null}
            {invoice.status === "UNPAID" ? "Cần thanh toán" : isPaid && invoice.supplementDue ? "Hóa đơn chính đã thanh toán" : status.label}
          </p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{formatMoney(invoice.finalAmount)}</p>
          {isPaid ? <p className="mt-1 text-sm">{[paymentMethodText[invoice.paymentMethod ?? ""], invoice.paidAt ? formatShortDateTime(invoice.paidAt) : null].filter(Boolean).join(" · ")}</p> : null}
          {invoice.paymentReference ? <p className="mt-1 break-all text-sm text-[var(--public-muted)]">Mã tham chiếu {invoice.paymentReference}</p> : null}
          <h1 className="mt-2 text-sm font-semibold">Mã hóa đơn {invoice.invoiceCode}</h1>
          <p className="mt-1 text-sm text-[var(--public-muted)]">{meta}</p>
          {invoiceNeedsCode(invoice) ? <VisitCodeButton visit={appointment} counter="cashier" className="mt-3" /> : null}
        </div>
        {invoice.status === "UNPAID" ? <div className="mt-4 lg:mt-0"><InvoicePayPanel invoice={invoice} /></div> : null}
      </header>

      <details open={!invoice.onlinePayment && !invoice.supplementDue} className="rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5">
        <summary className="cursor-pointer text-base font-bold">Chi phí{invoice.items?.length ? ` · ${invoice.items.length} mục` : ""}</summary>
          {invoice.items?.length ? (
            <ul className="mt-3 divide-y divide-[var(--public-divider)]">
              {invoice.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.description}</span>
                    <span className="block text-xs text-[var(--public-muted)]">Đơn giá {formatMoney(item.unitPrice)} × {item.quantity}</span>
{refundText(item.id) ? <span className="block text-xs font-semibold text-[var(--public-success)]">{refundText(item.id)}</span> : null}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatMoney(item.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-[var(--public-muted)]">Hóa đơn chưa có chi tiết hạng mục.</p>
          )}

          {invoice.supplements?.filter((supplement) => supplement.status !== "UNPAID").map(renderSupplement)}
          <dl className="mt-3 space-y-2 border-t border-[var(--public-divider)] pt-3 text-sm">
            {([
              discount > 0 ? ["Tổng chi phí", formatMoney(invoice.totalAmount)] : null,
              discount > 0 ? ["BHYT giảm trừ", `−${formatMoney(discount)}`] : null,
              ["Thành tiền", formatMoney(invoice.finalAmount)],
              isPaid && paid !== invoice.finalAmount ? ["Đã trả, gồm thuốc bổ sung", formatMoney(paid)] : null,
              isPaid && returned ? ["Đã hoàn", `−${formatMoney(returned)}`] : null,
              isPaid && pending ? ["Chờ hoàn", `−${formatMoney(pending)}`] : null,
              isPaid && (pending || returned) ? ["Còn lại sau hoàn", formatMoney(paid - pending - returned)] : null,
            ] as Array<[string, string] | null>).filter((row) => row !== null).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>
            ))}
          </dl>
      </details>
      <RelatedLinks related={invoice.related} current="invoice" />
    </div>
  );
}
