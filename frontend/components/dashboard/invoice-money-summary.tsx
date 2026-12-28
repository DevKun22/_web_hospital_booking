import { formatCurrency } from "@/lib/format";
import type { Invoice } from "@/lib/types";

// Ba con số của một lượt khám: đã thu, còn phải thu (kể cả hóa đơn bổ sung), đang chờ hoàn.
export function InvoiceMoneySummary({ invoice }: { invoice: Invoice }) {
  const supplements = invoice.supplements ?? [];
  const collected =
    invoice.status === "PAID"
      ? invoice.finalAmount + supplements.filter((item) => item.status === "PAID").reduce((sum, item) => sum + item.amount, 0) - (invoice.refundedAmount ?? 0)
      : 0;
  const due = invoice.amountDue ?? 0;
  const refund = invoice.refundPendingAmount ?? 0;
  // Khoản trả thừa cũng là tiền phải trả lại, nhưng hoàn riêng nên không tính vào phần bù trừ bên dưới.
  const surplus = invoice.paymentTransactions.filter((item) => item.surplusReason && !item.refundedAt).reduce((sum, item) => sum + item.amount, 0);
  const tiles = [
    { id: "collected", label: "Đã thu", value: collected, tone: "good" },
    { id: "due", label: "Còn phải thu", value: due, tone: "warn" },
    { id: "refund", label: invoice.refundInProgress ? "Chờ VNPay hoàn" : "Chờ hoàn", value: (invoice.refundInProgress?.amount ?? refund) + surplus, tone: "bad" },
  ];

  return (
    <div style={{ padding: "16px 20px 0" }}>
      <section aria-label="Tiền của lượt khám" className="ds-attn-grid ds-worktiles" style={{ marginBottom: 0 }}>
        {tiles.map((tile) => (
          <div key={tile.id} className="ds-attn" data-tone={tile.value > 0 ? tile.tone : undefined}>
            <span className="ds-attn__label">{tile.label}</span>
            <strong className="ds-attn__value ds-num">{formatCurrency(tile.value)}</strong>
          </div>
        ))}
      </section>
      {due > 0 && refund > 0 ? (
        <p className="ds-hint" style={{ margin: "8px 0 0" }}>
          Bù trừ tại quầy: <strong>{due >= refund ? `thu thêm ${formatCurrency(due - refund)}` : `trả lại người khám ${formatCurrency(refund - due)}`}</strong>. Thu và hoàn vẫn ghi riêng.
        </p>
      ) : null}
    </div>
  );
}
