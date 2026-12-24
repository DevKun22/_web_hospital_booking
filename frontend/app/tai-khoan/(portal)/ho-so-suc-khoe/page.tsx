"use client";

import Link from "next/link";
import { shouldRetryQuery } from "@/lib/query-retry";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Paperclip } from "lucide-react";
import { PersonFilter, usePersonFilter } from "@/components/patient/person-filter";
import { PersonName } from "@/components/patient/person-tag";
import { PatientEmptyState, PatientPageError, PatientPageHeader, PatientPageLoading, PatientRefreshButton } from "@/components/patient/patient-page-ui";
import { PrescriptionRow } from "@/components/patient/prescription-row";
import { useHealthRecords } from "@/features/portal/hooks";
import { formatShortDate } from "@/lib/format";
import type { PatientPrescription } from "@/lib/patient-portal-types";
import { useTabParam } from "@/lib/use-tab-param";

type Tab = "records" | "prescriptions";

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "records", label: "Kết quả khám" },
  { key: "prescriptions", label: "Đơn thuốc" },
];
const TAB_KEYS = TABS.map((item) => item.key);

const doctorLabel = (doctor: { title?: string | null; user: { fullName: string } }) => `${doctor.title ? `${doctor.title} ` : ""}${doctor.user.fullName}`;
const LIST_CLASS = "divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]";
const ROW_CLASS = "flex items-start gap-3 px-4 py-3.5 hover:bg-[var(--public-surface-muted)]";
const BADGE = "inline-flex rounded-full px-2 py-0.5 text-xs font-semibold";

type PersonRef = { patientName?: string; dependentProfileId?: string | null };
const personKey = (appointment?: PersonRef) => appointment?.dependentProfileId || "";
const personName = (appointment?: PersonRef) => appointment?.patientName || "";

const groupByVisit = (items: PatientPrescription[]) => {
  const visits = new Map<string, { appointment: PatientPrescription["appointment"]; prescriptions: PatientPrescription[] }>();
  for (const item of items) {
    const visit = visits.get(item.appointment.id);
    if (visit) visit.prescriptions.push(item);
    else visits.set(item.appointment.id, { appointment: item.appointment, prescriptions: [item] });
  }
  return [...visits.values()];
};

export default function HealthRecordsPage() {
  const [tab, setTab] = useTabParam(TAB_KEYS, "records");
  const query = useHealthRecords();
  const refreshFailed = query.isError && query.data !== undefined && shouldRetryQuery(0, query.error);
  const records = useMemo(() => query.data?.records ?? [], [query.data]);
  const prescriptions = useMemo(() => query.data?.prescriptions ?? [], [query.data]);

  const refs = useMemo(() => [...records.map((item) => item.appointment), ...prescriptions.map((item) => item.appointment)], [records, prescriptions]);
  const { people, active, setPerson, matches } = usePersonFilter(refs, personKey, personName);
  const visibleRecords = records.filter((item) => matches(item.appointment));
  // Mỗi lần khám một thẻ; máy chủ đã xếp lịch mới nhất trước và đơn cần làm gì đó đứng đầu trong thẻ.
  const allVisits = groupByVisit(prescriptions.filter((item) => matches(item.appointment)));
  const wantedVisit = useSearchParams().get("lich");
  const onlyVisit = allVisits.find((visit) => visit.appointment.id === wantedVisit);
  const visits = onlyVisit ? [onlyVisit] : allVisits;

  return (
    <div className="space-y-5">
      <PatientPageHeader title="Hồ sơ sức khỏe" description="Kết quả khám và đơn thuốc đã được cơ sở khám công bố." action={<PatientRefreshButton refreshing={query.isFetching} onRefresh={() => query.refetch()} />} />

      {refreshFailed ? (
        <PatientPageError hasData message={query.error instanceof Error ? query.error.message : "Vui lòng thử lại."} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : null}

      {query.isLoading ? (
        <PatientPageLoading />
      ) : (query.isError && !refreshFailed) || !query.data ? (
        <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tải được hồ sơ sức khỏe."} onRetry={() => query.refetch()} retrying={query.isFetching} />
      ) : (
        <>
          <PersonFilter people={people} active={active} onChange={setPerson} />

          <div role="tablist" aria-label="Loại hồ sơ" className="flex gap-6 border-b border-[var(--public-border)]">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => setTab(item.key)}
                className={`-mb-px min-h-11 border-b-2 text-sm font-semibold transition-colors ${tab === item.key ? "border-[var(--public-primary)] text-[var(--public-primary-dark)]" : "border-transparent text-[var(--public-muted)] hover:text-[var(--public-ink)]"}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "records" ? (
            visibleRecords.length ? (
              <ul className={LIST_CLASS}>
                {visibleRecords.map((record) => (
                  <li key={record.id}>
                    <Link href={`/tai-khoan/ho-so-suc-khoe/ket-qua/${record.id}`} className={ROW_CLASS}>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold"><PersonName item={{ patientName: record.appointment.patientName, dependentProfileId: record.appointment.dependentProfileId }} /></span>
                        <span className="block truncate text-xs text-[var(--public-muted)]">{formatShortDate(record.publishedAt || record.createdAt)} · {doctorLabel(record.doctor)} · {record.recordCode}</span>
                        <span className="mt-0.5 block truncate text-sm text-[var(--public-text-soft)]">{record.diagnosis || "Chưa có nội dung chẩn đoán"}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        {record.labResults.length ? <span className={`${BADGE} bg-[var(--public-primary-soft)] text-[var(--public-primary-dark)]`}>{record.labResults.length} xét nghiệm</span> : null}
                        {record.resultFile?.available ? <span className="inline-flex items-center gap-1 text-xs text-[var(--public-muted)]"><Paperclip className="h-3 w-3" aria-hidden="true" />Có tệp</span> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <PatientEmptyState title="Chưa có kết quả khám" description="Kết quả xuất hiện sau khi bác sĩ hoàn tất và cơ sở khám công bố hồ sơ." />
            )
          ) : visits.length ? (
            <div className="space-y-4">
              {onlyVisit ? (
                <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--public-text-soft)]">
                  Đang xem đơn thuốc của một lần khám.
                  <Link href="/tai-khoan/ho-so-suc-khoe?tab=prescriptions" className="inline-flex min-h-11 items-center font-semibold text-[var(--public-primary)]">Xem tất cả đơn thuốc</Link>
                </p>
              ) : null}
              {visits.map(({ appointment, prescriptions: items }) => (
                <section key={appointment.id} aria-label={`Đơn thuốc lịch khám ${formatShortDate(appointment.appointmentDate)} ${appointment.startTime}`} className="overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
                  <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[var(--public-divider)] bg-[var(--public-surface-muted)] px-4 py-3">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold">Lịch khám {formatShortDate(appointment.appointmentDate)} · {appointment.startTime}</h2>
                      <p className="text-xs text-[var(--public-muted)]"><PersonName item={{ patientName: personName(appointment), dependentProfileId: appointment.dependentProfileId }} /> · {doctorLabel(items[0].doctor)} · {items.length} đơn</p>
                    </div>
                    <Link href={`/tai-khoan/lich-hen/${appointment.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--public-primary)]">Xem lịch</Link>
                  </header>
                  <ul className="divide-y divide-[var(--public-divider)]">
                    {items.map((item) => <li key={item.id}><PrescriptionRow prescription={item} /></li>)}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <PatientEmptyState title="Chưa có đơn thuốc" description="Đơn thuốc xuất hiện sau khi bác sĩ phát hành chính thức." />
          )}
        </>
      )}
    </div>
  );
}
