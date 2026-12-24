"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useMutationToast } from "@/components/patient/patient-toast";
import { usePatientInvoice, usePayInvoice, usePaymentProviders } from "@/features/portal/hooks";
import { formatMoney } from "@/lib/format";
import type { PatientInvoice } from "@/lib/patient-portal-types";

/**
 * Việc cần làm của hóa đơn chưa thanh toán: trả online, trả tiếp giao dịch bỏ dở, hoặc chờ VNPay kiểm tra.
 * Tình trạng lấy từ chính hóa đơn nên tải lại trang hay đổi máy vẫn đúng; app nói cùng một lời.
 */
export function InvoicePayPanel({ invoice }: { invoice: PatientInvoice }) {
  const query = usePatientInvoice(invoice.id);
  const payment = usePayInvoice();
  const providersQuery = usePaymentProviders(true);
  const [checking, setChecking] = useState(false);
  const [stillWaiting, setStillWaiting] = useState(false);
  useMutationToast(payment, { fallbackError: "Không tạo được giao dịch." });

  const ongoing = invoice.onlinePayment;
  const providers = providersQuery.data ?? [];
  const busy = checking || payment.isPending;

  // Hỏi lại trước khi làm gì tiếp: có thể vừa trả xong ở cửa sổ khác. Mất mạng thì trả về null.
  const recheck = async () => {
    setChecking(true);
    const { data, isError } = await query.refetch();
    setChecking(false);
    return isError ? null : data ?? null;
  };
  const check = async () => {
    const latest = await recheck();
    setStillWaiting(Boolean(latest?.onlinePayment));
  };
  const continuePaying = async (provider: string) => {
    const latest = await recheck();
    if (latest?.status === "UNPAID" && !latest.onlinePayment?.underReview) payment.mutate({ invoiceId: invoice.id, provider });
  };

  const checkButton = (label: string) => (
    <button type="button" disabled={busy} onClick={check} className="public-button-secondary flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60">
      {checking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {label}
    </button>
  );
  const payButton = (provider: string, label: string, onClick: () => void) => (
    <button key={provider} type="button" disabled={busy} onClick={onClick} className="public-button-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-60">
      {payment.isPending && payment.variables?.provider === provider ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {label}
    </button>
  );

  if (ongoing?.underReview) {
    return (
      <div className="space-y-2">
        <div className="rounded-lg border-2 border-[var(--public-primary)] p-3 text-sm" role="status">
          <p className="font-bold">Giao dịch đang được kiểm tra</p>
          <p className="mt-1">Ngân hàng có thể đã trừ tiền nhưng VNPay chưa xác nhận. Vui lòng khoan thanh toán lại; cần gấp hãy liên hệ quầy thu ngân và đọc mã {ongoing.transactionCode}.</p>
        </div>
        {checkButton("Kiểm tra lại")}
      </div>
    );
  }

  if (ongoing) {
    return (
      <div className="space-y-2">
        <div className="rounded-lg border-2 border-[var(--public-warning)] p-3 text-sm" role="status">
          <p className="font-bold text-[var(--public-warning)]">Chưa nhận được kết quả thanh toán</p>
          <p className="mt-1">Chưa trả thì bấm thanh toán tiếp. Đã bị trừ tiền thì bấm kiểm tra lại, đừng trả lần nữa.</p>
          {stillWaiting ? <p className="mt-1 font-semibold">VNPay chưa gửi kết quả. Nếu đã bị trừ tiền, hãy đợi vài phút rồi kiểm tra lại hoặc hỏi quầy thu ngân.</p> : null}
        </div>
        {payButton(ongoing.provider, "Thanh toán tiếp", () => void continuePaying(ongoing.provider))}
        {checkButton("Tôi đã trả, kiểm tra lại")}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {providersQuery.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-[var(--public-muted)]" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải phương thức thanh toán...</p>
      ) : providers.length ? (
        providers.map((item) =>
          payButton(item.provider, `Thanh toán ${providers.length === 1 ? "online" : item.label} · ${formatMoney(invoice.finalAmount)}`, () => payment.mutate({ invoiceId: invoice.id, provider: item.provider })),
        )
      ) : (
        <p className="text-sm text-[var(--public-text-soft)]">Chưa có cổng thanh toán trực tuyến. Bạn có thể thanh toán tại cơ sở khám.</p>
      )}
      {/* Tên cổng dài nên ghi ở đây, nút chỉ nói việc và số tiền. */}
      {providers.length === 1 ? <p className="text-center text-xs text-[var(--public-muted)]">Qua {providers[0].label}.</p> : null}
      <p className="text-center text-xs text-[var(--public-muted)]">Hoặc trả tại quầy, đọc mã hóa đơn {invoice.invoiceCode}.</p>
    </div>
  );
}
