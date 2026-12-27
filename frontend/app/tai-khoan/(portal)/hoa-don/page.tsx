"use client";

import Link from "next/link";
import { shouldRetryQuery } from "@/lib/query-retry";
import { useMemo } from "react";
import { PersonFilter, usePersonFilter } from "@/components/patient/person-filter";
import { PersonName } from "@/components/patient/person-tag";
import { PatientEmptyState, PatientPageError, PatientPageHeader, PatientPageLoading, PatientRefreshButton } from "@/components/patient/patient-page-ui";
import { usePatientInvoices } from "@/features/portal/hooks";
import { formatMoney, formatShortDate } from "@/lib/format";
import type { PatientInvoice } from "@/lib/patient-portal-types";
import { invoiceStatusDisplay } from "@/lib/patient-status";
import { useTabParam } from "@/lib/use-tab-param";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { invoiceNeedsCode } from "@/lib/visit-code";

type Tab = "pending" | "paid" | "other";

const TABS: { key: Tab; label: string; empty: string }[] = [
  { key: "pending", label: "Chờ trả", empty: "Không có hóa đơn chờ thanh toán" },
  { key: "paid", label: "Đã thanh toán", empty: "Chưa có hóa đơn đã thanh toán" },
  { key: "other", label: "Hủy / hoàn", empty: "Không có hóa đơn đã hủy hoặc hoàn tiền" },
];
const TAB_KEYS = TABS.map((item) => item.key);

const dueOf = (invoice: PatientInvoice) => (invoice.status === "UNPAID" ? invoice.finalAmount : invoice.supplementDue || 0);
const tabOf = (invoice: PatientInvoice): Tab => (invoice.status === "UNPAID" || dueOf(invoice) > 0 ? "pending" : invoice.status === "PAID" ? "paid" : "other");
// Hóa đơn của lịch cũ chưa gắn hồ sơ người thân tính là của bản thân.
const personKey = (invoice: PatientInvoice) => invoice.appointment.dependentProfileId || "";
const personName = (invoice: PatientInvoice) => invoice.appointment.patientName || "";

export default function PatientInvoicesPage() {
  const [tab, setTab] = useTabParam(TAB_KEYS, "pending");
  const query = usePatientInvoices();
  const refreshFailed = query.isError && query.data !== undefined && shouldRetryQuery(0, query.error);
  const invoices = useMemo(() => query.data ?? [], [query.data]);

  const pending = invoices.filter((invoice) => tabOf(invoice) === "pending");
  const pendingTotal = pending.reduce((sum, invoice) => sum + dueOf(invoice), 0);
  const { people, active, setPerson, matches } = usePersonFilter(invoices, personKey, personName);
  const items = invoices.filter((invoice) => tabOf(invoice) === tab && matches(invoice));
  const current = TABS.find((item) => item.key === tab)!;

  return (
    <div className="space-y-5">
      <PatientPageHeader title="Hóa đơn" description="Chi phí và thanh toán của từng lần khám." action={<PatientRefreshButton refreshing={query.isFetching} onRefresh={() => query.refetch()} />} />

      {refreshFailed ? (
        <PatientPageError hasData message={query.error instanceof Error ? query.error.message : "Vui lòng thử lại."} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : null}

      {query.isLoading ? (
        <PatientPageLoading />
      ) : (query.isError && !refreshFailed) || !query.data ? (
        <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tải được hóa đơn."} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : (
        <>
          {pending.length ? (
            <section aria-label="Cần thanh toán" className="flex items-center justify-between gap-3 rounded-xl border-2 border-[var(--public-primary)] bg-[var(--public-surface)] px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs text-[var(--public-muted)]">Cần thanh toán · {pending.length} hóa đơn</p>
                <p className="whitespace-nowrap text-xl font-bold tabular-nums">{formatMoney(pendingTotal)}</p>
              </div>
              {pending.length === 1 ? (
                <Link href={`/tai-khoan/hoa-don/${pending[0].id}`} className="public-button-primary inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg px-4 text-sm font-semibold">{pending[0].status === "UNPAID" ? "Thanh toán" : "Xem"}</Link>
              ) : null}
            </section>
          ) : null}

          <PersonFilter people={people} active={active} onChange={setPerson} />

          <div role="tablist" aria-label="Lọc hóa đơn" className="grid grid-cols-3 border-b border-[var(--public-border)] sm:flex sm:gap-6">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => setTab(item.key)}
                className={`-mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 text-sm font-semibold transition-colors ${tab === item.key ? "border-[var(--public-primary)] text-[var(--public-primary-dark)]" : "border-transparent text-[var(--public-muted)] hover:text-[var(--public-ink)]"}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {invoices.length === 0 ? (
            <PatientEmptyState
              title="Chưa có hóa đơn"
              description="Hóa đơn xuất hiện sau khi cơ sở khám lập chi phí cho lần khám."
              action={<Link href="/tai-khoan/lich-hen" className="public-button-secondary inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold">Xem lịch hẹn</Link>}
            />
          ) : items.length === 0 ? (
            <PatientEmptyState title={current.empty} description="Hóa đơn phù hợp sẽ tự xuất hiện ở đây khi có thay đổi." />
          ) : (
            <ul className="divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
              {items.map((invoice) => {
                const atCounter = invoice.supplementDue || 0;
                const status = invoiceStatusDisplay(atCounter > 0 ? "UNPAID" : invoice.status);
                const name = invoice.appointment.patientName;
                return (
                  <li key={invoice.id}>
                    <Link href={`/tai-khoan/hoa-don/${invoice.id}`} className="block space-y-1 px-4 py-3.5 hover:bg-[var(--public-surface-muted)]">
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0 text-sm font-semibold">{name ? <PersonName item={{ patientName: name, dependentProfileId: invoice.appointment.dependentProfileId }} /> : invoice.invoiceCode}</span>
                        <span className="shrink-0 text-sm font-bold tabular-nums">{formatMoney(atCounter || invoice.finalAmount)}</span>
                      </span>
                      <span className="block text-xs text-[var(--public-muted)]">
                        {invoice.invoiceCode} · {formatShortDate(invoice.status === "PAID" && invoice.paidAt ? invoice.paidAt : invoice.createdAt)}
                      </span>
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-xs text-[var(--public-muted)]">{invoice.appointment.department.name}</span>
                        <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${status.style}`}>{atCounter > 0 ? "Trả tại quầy" : status.label}</span>
                      </span>
                      {invoice.refundPending ? <span className="block text-right text-xs font-semibold text-[var(--public-success)]">Chờ hoàn {formatMoney(invoice.refundPending)}</span> : null}
                      {invoice.refundInProgress ? <span className="block text-right text-xs font-semibold text-[var(--public-success)]">Đang xử lý hoàn {formatMoney(invoice.refundInProgress.amount)}</span> : null}
                    </Link>
                    {invoiceNeedsCode(invoice) ? <div className="px-4 pb-3.5 pt-2"><VisitCodeButton visit={invoice.appointment} counter="cashier" /></div> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
