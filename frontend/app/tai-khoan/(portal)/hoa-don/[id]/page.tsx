"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import { RelatedLinks } from "@/components/patient/related-links";
import { DeclineSupplement } from "@/components/patient/decline-supplement";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { useMutationToast } from "@/components/patient/patient-toast";
import { usePatientInvoice, usePayInvoice, usePaymentProviders } from "@/features/portal/hooks";
import { formatMoney, formatShortDate } from "@/lib/format";
import { invoiceStatusDisplay } from "@/lib/patient-status";

const refundReasonText = { CANCELLED: "bác sĩ hủy đơn thuốc", OUTSIDE: "bạn tự mua thuốc", OUT_OF_STOCK: "kho hết thuốc" } as const;

export default function InvoiceDetailPage() {
  const id = String(useParams<{ id: string }>().id || "");
  const [selected, setSelected] = useState<string | null>(null);
  const query = usePatientInvoice(id);
  const payment = usePayInvoice();
  const providersQuery = usePaymentProviders(query.data?.status === "UNPAID");
  useMutationToast(payment, { fallbackError: "Không tạo được giao dịch." });
  if (query.isLoading) return <PatientPageLoading label="Đang tải hóa đơn..." />;
  if (query.isError || !query.data) return <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tìm thấy hóa đơn."} onRetry={() => query.refetch()} />;

  const invoice = query.data;
  const providers = providersQuery.data ?? [];
  const status = invoiceStatusDisplay(invoice.status);
  const discount = invoice.bhytDiscount || 0;
  const { appointment } = invoice;
  const meta = [
    appointment.patientName ? `Khám cho ${appointment.patientName}` : null,
    appointment.department.name,
    `lịch ${appointment.bookingCode}`,
    appointment.appointmentDate ? formatShortDate(appointment.appointmentDate) : null,
  ].filter(Boolean).join(" · ");

  const renderSupplement = (supplement: NonNullable<typeof invoice.supplements>[number]) => (
            <div key={supplement.id} className={`rounded-lg p-4 ${supplement.status === "UNPAID" ? "border-2 border-[var(--public-warning)] bg-[var(--public-warning-soft)]" : "mt-4 border border-[var(--public-border)]"}`}>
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
  const paid = invoice.status === "PAID" ? invoice.finalAmount + (invoice.supplements ?? []).filter((item) => item.status === "PAID").reduce((sum, item) => sum + item.amount, 0) : 0;
  const pending = invoice.refundPending ?? 0;
  const returned = invoice.refunded ?? 0;

  return (
    <div className="space-y-5">
      <Link href="/tai-khoan/hoa-don" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--public-text-soft)] hover:text-[var(--public-primary)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Quay lại hóa đơn
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{invoice.invoiceCode}</h1>
          <p className="mt-1 text-sm text-[var(--public-muted)]">{meta}</p>
        </div>
        <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${status.style}`}>{status.label}</span>
      </header>

      {pending ? (
        <section className="rounded-xl border-2 border-[var(--public-success)] bg-[var(--public-surface)] p-5" aria-label="Tiền chờ hoàn">
          <h2 className="text-lg font-bold text-[var(--public-success)]">Nhận lại {formatMoney(pending)}</h2>
          <p className="mt-1 text-sm">Đến quầy thu ngân và đọc mã hóa đơn {invoice.invoiceCode}.</p>
        </section>
      ) : null}
      {invoice.supplements?.filter((supplement) => supplement.status === "UNPAID").map(renderSupplement)}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5">
          <h2 className="text-base font-bold">Chi phí</h2>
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
        </section>

        <aside className="h-fit rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5">
          <h2 className="text-base font-bold">Thanh toán</h2>
          <dl className="mt-3 space-y-2 text-sm">
            {discount > 0 ? <div className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">Tổng chi phí</dt><dd className="font-semibold tabular-nums">{formatMoney(invoice.totalAmount)}</dd></div> : null}
            {discount > 0 ? <div className="flex justify-between gap-3 text-[var(--public-success)]"><dt>Giảm trừ BHYT</dt><dd className="font-semibold tabular-nums">−{formatMoney(discount)}</dd></div> : null}
            <div className="flex justify-between gap-3 border-t border-[var(--public-divider)] pt-3 text-base">
              <dt className="font-bold">{invoice.status === "UNPAID" ? "Cần thanh toán" : "Thành tiền"}</dt>
              <dd className="font-bold tabular-nums text-[var(--public-primary-dark)]">{formatMoney(invoice.finalAmount)}</dd>
            </div>
          </dl>

          {invoice.status === "PAID" ? (
            <dl className="mt-4 space-y-2 border-t border-[var(--public-divider)] pt-3 text-sm">
              {([
                ["Đã trả", formatMoney(paid)],
                returned ? ["Đã hoàn", `−${formatMoney(returned)}`] : null,
                pending ? ["Chờ hoàn", `−${formatMoney(pending)}`] : null,
                pending || returned ? ["Còn lại sau hoàn", formatMoney(paid - pending - returned)] : null,
                ["Trả lúc", [formatShortDate(invoice.paidAt), invoice.paymentMethod].filter(Boolean).join(" · ")],
              ] as Array<[string, string] | null>).filter((row) => row !== null).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>
              ))}
            </dl>
          ) : invoice.status === "UNPAID" ? (
            <div className="mt-4 space-y-2">
              {providersQuery.isLoading ? (
                <p className="flex items-center gap-2 text-sm text-[var(--public-muted)]" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải phương thức thanh toán...</p>
              ) : providers.length ? (
                providers.map((provider) => (
                  <button
                    key={provider.provider}
                    type="button"
                    disabled={payment.isPending}
                    onClick={() => {
                      setSelected(provider.provider);
                      payment.mutate({ invoiceId: id, provider: provider.provider });
                    }}
                    className="public-button-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60"
                  >
                    {payment.isPending && selected === provider.provider ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                    Thanh toán {formatMoney(invoice.finalAmount)} qua {provider.label}
                  </button>
                ))
              ) : (
                <p className="rounded-lg bg-[var(--public-surface-muted)] p-4 text-sm text-[var(--public-text-soft)]">Chưa có cổng thanh toán trực tuyến. Thanh toán trực tiếp theo hướng dẫn của cơ sở khám.</p>
              )}
              <p className="flex items-start gap-2 pt-1 text-xs leading-5 text-[var(--public-muted)]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                Không chuyển khoản theo đường dẫn nhận qua tin nhắn hoặc tên miền không thuộc cơ sở khám.
              </p>
            </div>
          ) : (
            <p className={`mt-4 rounded-lg p-4 text-sm font-semibold ${status.style}`}>{status.label}{invoice.status === "REFUNDED" && invoice.paidAt ? ` · đã thanh toán ${formatShortDate(invoice.paidAt)}` : ""}</p>
          )}
        </aside>
      </div>
      <RelatedLinks related={invoice.related} current="invoice" />
    </div>
  );
}
