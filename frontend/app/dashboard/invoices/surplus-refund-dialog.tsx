"use client";

import { useState } from "react";
import { DsButton, DsDialog, DsField, DsInput, DsKeyValue, DsNotice } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { formatVietnamDateTime } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import type { InvoicePayment } from "./invoice-model";
import { RefundChoice } from "./refund-dialog";
import { requestVnpayRefund } from "./vnpay-refund";

type How = "AUTO" | "PORTAL" | "CASH" | "RELEASE";

/** Hoàn riêng một khoản trả thừa: đúng giao dịch đó, hóa đơn giữ nguyên trạng thái. */
export function SurplusRefundDialog({
  invoice,
  payment,
  onClose,
  onDone,
}: {
  invoice: Invoice;
  payment: InvoicePayment;
  onClose: () => void;
  onDone: (updated: Invoice, message: string) => Promise<void>;
}) {
  // Đã gửi VNPay thì chỉ còn ghi kết quả, không mở thêm cách trả tiền nào để khỏi trả hai lần.
  const waiting = Boolean(payment.refundAttemptedAt);
  const [how, setHow] = useState<How>(waiting ? "PORTAL" : "AUTO");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const amount = formatCurrency(payment.amount);
  const needsReference = how === "PORTAL" || how === "CASH";
  const confirmText =
    how === "AUTO" ? `Tôi hiểu yêu cầu chuyển ${amount} gửi tới VNPay không hoàn tác được.` : how === "RELEASE" ? "Cổng VNPay cho biết yêu cầu này không được hoàn." : `Đã trả ${amount} cho người khám.`;
  const choose = (value: How) => {
    setHow(value);
    setConfirmed(false);
    setProblem("");
  };

  const submit = async () => {
    const code = reference.trim();
    const invalid = needsReference && code.length < 3
      ? how === "CASH" ? "Nhập số phiếu chi." : "Nhập mã hoàn tiền trên cổng VNPay."
      : needsReference && [payment.providerOrderId, payment.transactionCode].includes(code)
        ? "Đây là mã giao dịch thanh toán, không phải mã hoàn tiền."
        : confirmed ? "" : "Đánh dấu xác nhận trước khi tiếp tục.";
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    const path = `/payments/${payment.id}/refund`;
    const base = `/dashboard/invoices/${invoice.id}${path}`;
    const done = `Đã hoàn ${amount}. Hóa đơn giữ nguyên trạng thái.`;
    try {
      if (how === "AUTO") {
        const sent = await requestVnpayRefund(invoice.id, `${path}/vnpay`);
        await onDone(sent.invoice, sent.invoice.paymentTransactions.find((item) => item.id === payment.id)?.refundedAt ? done : sent.message);
      } else if (how === "RELEASE") {
        await onDone(await apiRequest<Invoice>(`${base}/vnpay`, { method: "DELETE" }), "Đã gỡ yêu cầu hoàn. Có thể hoàn lại bằng cách khác.");
      } else {
        await onDone(await apiRequest<Invoice>(base, { method: "PATCH", body: { method: how === "CASH" ? "CASH" : "VNPAY", reference: code } }), done);
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Không hoàn tiền được");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DsDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={payment.surplusReason === "DUPLICATE" ? "Hoàn khoản trùng" : "Hoàn khoản thừa"}
      description={`${invoice.invoiceCode} · trạng thái hóa đơn không đổi`}
      size="md"
      footer={
        <>
          <DsButton onClick={onClose}>Đóng</DsButton>
          <DsButton variant={how === "AUTO" ? "danger" : "primary"} loading={busy} onClick={() => void submit()}>
            {how === "RELEASE" ? "Gỡ yêu cầu hoàn" : how === "AUTO" ? `Hoàn ${amount} qua VNPay` : `Ghi nhận đã hoàn ${amount}`}
          </DsButton>
        </>
      }
    >
      <div style={{ display: "grid", gap: 8 }}>
        <DsKeyValue items={[{ label: "Giao dịch", value: payment.transactionCode }, { label: "Trả lại", value: amount }]} />
        {waiting ? (
          <DsNotice tone="warn">Đã gửi yêu cầu hoàn tới VNPay lúc {formatVietnamDateTime(payment.refundAttemptedAt!)}. Xem kết quả trên cổng VNPay rồi ghi lại ở đây.</DsNotice>
        ) : (
          <RefundChoice name="surplus-how" checked={how === "AUTO"} title="Gửi yêu cầu qua VNPay" onSelect={() => choose("AUTO")} />
        )}
        <RefundChoice name="surplus-how" checked={how === "PORTAL"} title={waiting ? "Đã hoàn xong" : "Đã hoàn trên cổng VNPay"} onSelect={() => choose("PORTAL")} />
        {waiting ? (
          <RefundChoice name="surplus-how" checked={how === "RELEASE"} title="Không hoàn được" note="Gỡ yêu cầu này để hoàn lại bằng cách khác." onSelect={() => choose("RELEASE")} />
        ) : (
          <RefundChoice name="surplus-how" checked={how === "CASH"} title="Trả tiền mặt tại quầy" onSelect={() => choose("CASH")} />
        )}
        {needsReference ? (
          <DsField label={how === "CASH" ? "Số phiếu chi" : "Mã hoàn tiền"} htmlFor="surplus-reference" required>
            <DsInput id="surplus-reference" value={reference} maxLength={100} onChange={(event) => { setReference(event.target.value); setProblem(""); }} />
          </DsField>
        ) : null}
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <input type="checkbox" checked={confirmed} onChange={(event) => { setConfirmed(event.target.checked); setProblem(""); }} style={{ marginTop: 3 }} />
          <span>{confirmText}</span>
        </label>
        {problem ? <DsNotice tone="bad">{problem}</DsNotice> : null}
      </div>
    </DsDialog>
  );
}
