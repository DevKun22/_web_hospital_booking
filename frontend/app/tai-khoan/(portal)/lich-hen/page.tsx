"use client";

import Link from "next/link";
import { shouldRetryQuery } from "@/lib/query-retry";
import { useMemo } from "react";
import { CalendarPlus, ChevronRight } from "lucide-react";
import { PersonFilter, usePersonFilter } from "@/components/patient/person-filter";
import { DateBlock, doctorLine, StatusChip, timeRange } from "@/components/patient/appointment-parts";
import { PatientEmptyState, PatientPageError, PatientPageHeader, PatientPageLoading, PatientRefreshButton } from "@/components/patient/patient-page-ui";
import { usePatientAppointments } from "@/features/portal/hooks";
import { appointmentStart, isOverdueAppointment, isUpcomingAppointment } from "@/lib/appointment-time";
import { formatWeekdayDate } from "@/lib/format";
import type { PatientAppointment } from "@/lib/patient-portal-types";
import { CANCELLED_APPOINTMENT_STATUSES } from "@/lib/patient-status";
import { useTabParam } from "@/lib/use-tab-param";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { appointmentNeedsCode } from "@/lib/visit-code";

type Filter = "upcoming" | "history" | "cancelled";

const TABS: { key: Filter; label: string; empty: string }[] = [
  { key: "upcoming", label: "Sắp tới", empty: "Chưa có lịch khám sắp tới" },
  { key: "history", label: "Đã qua", empty: "Chưa có lịch đã qua" },
  { key: "cancelled", label: "Đã hủy, đổi", empty: "Không có lịch đã hủy hoặc đã đổi" },
];
const TAB_KEYS = TABS.map((item) => item.key);

// Lịch cũ chưa gắn hồ sơ người thân tính là của bản thân.
const personKey = (item: PatientAppointment) => item.dependentProfileId || "";
const personName = (item: PatientAppointment) => item.patientName;
const NONE: PatientAppointment[] = [];

function applyFilter(items: PatientAppointment[], filter: Filter) {
  const now = new Date();
  const matches = items.filter((item) => {
    if (filter === "cancelled") return CANCELLED_APPOINTMENT_STATUSES.has(item.status);
    if (filter === "upcoming") return isUpcomingAppointment(item, now);
    return item.status === "COMPLETED" || item.status === "NO_SHOW" || isOverdueAppointment(item, now);
  });
  // Sắp tới: gần nhất trước. Còn lại: mới nhất trước.
  return matches.sort((a, b) => (filter === "upcoming" ? 1 : -1) * (appointmentStart(a).getTime() - appointmentStart(b).getTime()));
}

export default function PatientAppointmentsPage() {
  const [filter, setFilter] = useTabParam(TAB_KEYS, "upcoming");
  const query = usePatientAppointments();
  const refreshFailed = query.isError && query.data !== undefined && shouldRetryQuery(0, query.error);
  const appointments = query.data ?? NONE;
  const { people, active, setPerson, matches } = usePersonFilter(appointments, personKey, personName);
  const items = useMemo(() => applyFilter(appointments.filter(matches), filter), [appointments, matches, filter]);
  const tab = TABS.find((item) => item.key === filter)!;

  return (
    <div className="space-y-5">
      <PatientPageHeader
        title="Lịch hẹn"
        action={
          <div className="flex gap-2">
          <PatientRefreshButton refreshing={query.isFetching} onRefresh={() => query.refetch()} />
          <Link href="/dat-lich" className="public-button-primary hidden min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold lg:inline-flex">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            Đặt lịch mới
          </Link>
          </div>
        }
      />

      <div role="tablist" aria-label="Lọc lịch hẹn" className="flex gap-6 border-b border-[var(--public-border)]">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            onClick={() => setFilter(item.key)}
            className={`-mb-px min-h-11 border-b-2 text-sm font-semibold transition-colors ${
              filter === item.key ? "border-[var(--public-primary)] text-[var(--public-primary-dark)]" : "border-transparent text-[var(--public-muted)] hover:text-[var(--public-ink)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <PersonFilter people={people} active={active} onChange={setPerson} />

      {refreshFailed ? (
        <PatientPageError hasData message={query.error instanceof Error ? query.error.message : "Vui lòng thử lại."} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : null}

      {query.isLoading ? (
        <PatientPageLoading label="Đang tải lịch hẹn..." />
      ) : query.isError && !refreshFailed ? (
        <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tải được lịch hẹn."} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : items.length === 0 ? (
        <PatientEmptyState
          title={tab.empty}
          description={filter === "upcoming" ? "Lịch mới đặt sẽ xuất hiện ở đây ngay sau khi bạn xác thực OTP." : "Các lịch phù hợp sẽ tự xuất hiện ở đây khi có thay đổi."}
          action={filter === "upcoming" ? <Link href="/dat-lich" className="public-button-primary inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold">Đặt lịch khám</Link> : undefined}
        />
      ) : (
        <ul className="divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
          {items.map((item) => {
            const own = personKey(item) === "";
            return (
              <li key={item.id}>
                <Link href={`/tai-khoan/lich-hen/${item.id}`} className="flex items-start gap-3 p-4 hover:bg-[var(--public-surface-muted)]">
                  <DateBlock date={item.appointmentDate} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="min-w-0 break-words font-bold">{item.patientName}</span>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${own ? "bg-[var(--public-primary-soft)] text-[var(--public-primary-dark)]" : "bg-[var(--public-surface-muted)] text-[var(--public-text-soft)]"}`}>{own ? "Bản thân" : "Người thân"}</span>
                      </p>
                      <StatusChip item={item} />
                    </div>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums">{timeRange(item)} · {formatWeekdayDate(item.appointmentDate)}</p>
                    <p className="mt-1.5 text-sm">{doctorLine(item)}</p>
                    <p className="text-sm text-[var(--public-muted)]">{item.department.name}{item.package ? ` · ${item.package.name}` : ""}</p>
                    <p className="mt-1 text-xs text-[var(--public-muted)]">Mã {item.bookingCode}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 self-center text-[var(--public-muted)]" aria-hidden="true" />
                </Link>
                {appointmentNeedsCode(item.status, isOverdueAppointment(item)) ? <div className="px-4 pb-4 pt-2"><VisitCodeButton visit={item} counter="reception" /></div> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
