import { formatCurrency } from "@/lib/format";
import { COST_NOTE, visitCostLines } from "@/lib/visit-cost";

// Bảng chi phí dự kiến dùng chung cho phiếu đặt lịch, hộp thoại kiểm tra và chi tiết lịch khám.
export function VisitCost({ total, ...input }: Parameters<typeof visitCostLines>[0] & { total: number }) {
  return (
    <>
      <dl className="space-y-2 text-sm">
        {visitCostLines(input).map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0 break-words text-[var(--public-muted)]">{line.label}</dt>
            <dd className={`shrink-0 font-semibold tabular-nums ${line.included ? "text-[var(--public-success)]" : "text-[var(--public-ink)]"}`}>{line.value}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-[var(--public-divider)] pt-2">
          <dt className="font-semibold text-[var(--public-ink)]">Tạm tính</dt>
          <dd className="text-lg font-bold tabular-nums text-[var(--public-primary-dark)]">{formatCurrency(total)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs leading-5 text-[var(--public-muted)]">{input.packageName ? COST_NOTE.package : COST_NOTE.doctor}</p>
    </>
  );
}
