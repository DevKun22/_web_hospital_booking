"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import {
  DsButton,
  DsDataTable,
  DsKeyValue,
  DsNotice,
  DsPageHeader,
  DsPane,
  DsPanel,
  DsSplit,
  DsStatusPill,
  DsTabs,
  type DsColumn,
  useActionToast,
} from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { appointmentStatusLabel as statusLabel, appointmentStatusTone as statusTone } from "@/lib/appointment-status";
import { useAuth } from "@/lib/auth";
import { useDoctorDashboardOverview, type UnfinishedRecord } from "@/lib/dashboard-overview-query";
import { formatVietnamDate, getVietnamDateInput } from "@/lib/date";
import { nextVisitOf, visitTabOf, type VisitTab } from "@/lib/doctor-day";
import { recordGapsText } from "@/lib/exam-completion-guard";
import { examRecordHref, recordListHref } from "@/lib/exam-navigation";
import { can } from "@/lib/permissions";
import type { Appointment } from "@/lib/types";

// Trang chủ của bác sĩ: ca tiếp theo, lịch hôm nay, rồi mới tới việc còn dở của các ngày trước.
// Ca đã có hồ sơ (đang khám, đã khám) luôn mở thẳng màn khám; ca chưa bắt đầu thì mở thông tin người khám.

const hasRecord = (item: Appointment) => item.status === "IN_PROGRESS" || item.status === "COMPLETED";

const unfinishedTitle = (record: UnfinishedRecord) =>
  record.gaps.includes("CONCLUSION") ? `Hồ sơ của ${record.appointment.patientName} chưa ghi xong` : `Đơn thuốc của ${record.appointment.patientName} chưa phát hành`;

export function DoctorHome() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const today = useMemo(() => getVietnamDateInput(), []);
  const result = useDoctorDashboardOverview(today, true);
  const data = result.data ?? null;

  const [tab, setTab] = useState<VisitTab | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useActionToast({ notice, error, clear: () => { setNotice(""); setError(""); } });

  const visits = useMemo(() => [...(data?.todayAppointments ?? [])].sort((a, b) => a.startTime.localeCompare(b.startTime)), [data]);
  const next = nextVisitOf(visits);
  const selected = visits.find((item) => item.id === selectedId) ?? null;
  const countOf = (id: VisitTab) => visits.filter((item) => visitTabOf(item.status) === id).length;

  const unfinishedRecords = data?.unfinishedRecords ?? [];
  const unfinished = data?.counts.unfinished ?? 0;
  const overdue = data?.counts.overdue ?? 0;
  const draftRecords = data?.counts.draftRecords ?? 0;
  const freeSlots = data?.counts.freeSlots ?? 0;

  const canStart = can(user, "appointment.exam_start");
  const startExam = async (appointment: Appointment) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest<Appointment>(`/dashboard/appointments/${appointment.id}/start`, { method: "PATCH" });
      setNotice("Đã bắt đầu khám");
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push(examRecordHref(appointment.bookingCode));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không bắt đầu khám được");
    } finally {
      setBusy(false);
    }
  };

  const openVisit = (appointment: Appointment) => {
    if (hasRecord(appointment)) router.push(examRecordHref(appointment.bookingCode));
    else setSelectedId(appointment.id);
  };

  // Một ca chỉ có một bước tiếp theo, giống nhau ở mọi chỗ trên trang này.
  const step = (appointment: Appointment, primary = false) => {
    if (hasRecord(appointment)) {
      return (
        <Link href={examRecordHref(appointment.bookingCode)} className={`ds-btn${primary ? " ds-btn--primary" : ""}`} onClick={(event) => event.stopPropagation()}>
          {appointment.status === "IN_PROGRESS" ? "Khám tiếp" : "Mở hồ sơ"}
        </Link>
      );
    }
    if (appointment.status === "CHECKED_IN" && canStart) {
      return (
        <DsButton
          variant={primary ? "primary" : "default"}
          disabled={busy}
          onClick={(event) => {
            event.stopPropagation();
            void startExam(appointment);
          }}
        >
          Bắt đầu khám
        </DsButton>
      );
    }
    return null;
  };

  const columns: DsColumn<Appointment>[] = [
    { key: "time", header: "Giờ", cell: (row) => (row.queueNumber ? `${row.startTime} · ${row.queueNumber}` : row.startTime), mono: true, width: "92px" },
    {
      key: "patient",
      header: "Người khám",
      cell: (row) => (
        <div>
          <strong>{row.patientName}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.bookingCode}</div>
        </div>
      ),
    },
    { key: "reason", header: "Lý do khám", cell: (row) => row.reason || "Khám bác sĩ" },
    { key: "status", header: "Trạng thái", cell: (row) => <DsStatusPill tone={statusTone(row.status)}>{statusLabel[row.status]}</DsStatusPill> },
    { key: "step", header: "Bước tiếp", align: "num", cell: (row) => step(row) },
  ];

  const tabs = [
    { id: "all", label: "Tất cả", count: visits.length },
    { id: "waiting", label: "Chờ khám", count: countOf("waiting") },
    { id: "progress", label: "Đang khám", count: countOf("progress") },
    { id: "done", label: "Hoàn tất", count: countOf("done") },
    { id: "missed", label: "Không diễn ra", count: countOf("missed") },
  ];

  const pane = selected ? (
    <DsPane
      title={`${selected.patientName} · ${selected.startTime} – ${selected.endTime}`}
      badge={<DsStatusPill tone={statusTone(selected.status)}>{statusLabel[selected.status]}</DsStatusPill>}
      onClose={() => setSelectedId(null)}
      footer={step(selected, true) ?? undefined}
    >
      {selected.allergyAlert ? <DsNotice tone="bad">Dị ứng đã khai báo: {selected.allergyAlert}</DsNotice> : null}
      <DsKeyValue
        items={[
          { label: "Mã lịch hẹn", value: <span className="ds-mono">{selected.bookingCode}</span> },
          { label: "Điện thoại", value: selected.patientPhone },
          { label: "Lý do khám", value: selected.reason || "Khám bác sĩ" },
          { label: "Dị ứng", value: selected.allergies || "Không khai báo" },
          { label: "Tiền sử", value: selected.medicalHistory || "Không khai báo" },
        ]}
      />
    </DsPane>
  ) : null;

  return (
    <>
      <DsPageHeader
        title="Việc của tôi"
        description={data ? `${formatVietnamDate(today)} · ${visits.length} lịch hôm nay · còn ${freeSlots} giờ trống` : formatVietnamDate(today)}
        actions={
          <>
            <DsButton onClick={() => void result.refetch()} disabled={result.isFetching} aria-label="Làm mới dữ liệu">
              <RefreshCw className={result.isFetching ? "ds-spin" : undefined} aria-hidden="true" />
              Làm mới
            </DsButton>
            <Link href="/dashboard/schedules" className="ds-btn">
              Lịch làm việc
            </Link>
          </>
        }
      />

      {result.error ? <DsNotice tone="bad">{result.error instanceof Error ? result.error.message : "Không tải được dữ liệu hôm nay"}</DsNotice> : null}

      <DsSplit
        list={
          <>
            {next ? (
              <section className="ds-next" aria-label="Ca tiếp theo">
                <div className="ds-todo__text">
                  <small>{next.status === "IN_PROGRESS" ? "Đang khám" : "Ca tiếp theo"}</small>
                  <strong>
                    {next.startTime} · {next.patientName}
                  </strong>
                  <small>
                    {next.reason || "Khám bác sĩ"}
                    {next.allergyAlert ? <span className="ds-next__alert"> · Dị ứng: {next.allergyAlert}</span> : null}
                  </small>
                </div>
                <DsStatusPill tone={statusTone(next.status)}>{statusLabel[next.status]}</DsStatusPill>
                {step(next, true) ?? <DsButton onClick={() => setSelectedId(next.id)}>Xem thông tin</DsButton>}
              </section>
            ) : null}

            <DsPanel title="Lịch hôm nay" flush>
              <DsTabs label="Lọc ca khám theo trạng thái" items={tabs} value={tab} onChange={(id) => setTab(id as VisitTab | "all")} />
              <DsDataTable
                caption="Lịch khám hôm nay"
                columns={columns}
                rows={tab === "all" ? visits : visits.filter((item) => visitTabOf(item.status) === tab)}
                rowKey={(row) => row.id}
                loading={result.isLoading}
                emptyTitle="Chưa có ca khám nào"
                emptyDescription="Ca khám sẽ hiện ở đây khi có lịch hẹn mới trong ngày."
                selectedKey={selectedId}
                onRowClick={openVisit}
              />
            </DsPanel>

            {unfinished + overdue > 0 ? (
              <DsPanel title={`Còn dở (${unfinished + overdue})`} flush>
                {overdue ? (
                  <div className="ds-todo">
                    <span className="ds-todo__dot is-warn" aria-hidden="true" />
                    <div className="ds-todo__text">
                      <strong>{overdue} lịch đã quá giờ chưa được ghi nhận</strong>
                      <small>Ca đang khám dở hoặc người khám chưa được tiếp nhận</small>
                    </div>
                    <Link href="/dashboard/appointments" className="ds-btn">Xem lịch</Link>
                  </div>
                ) : null}
                {unfinishedRecords.map((record) => (
                  <div key={record.id} className="ds-todo">
                    <span className="ds-todo__dot is-warn" aria-hidden="true" />
                    <div className="ds-todo__text">
                      <strong>{unfinishedTitle(record)}</strong>
                      <small>
                        Khám ngày {formatVietnamDate(record.appointment.appointmentDate)} · còn thiếu: {recordGapsText(record.gaps)}
                      </small>
                    </div>
                    <Link href={examRecordHref(record.appointment.bookingCode, record.gaps.includes("CONCLUSION") ? undefined : "rx")} className="ds-btn">
                      {record.gaps.includes("CONCLUSION") ? "Ghi tiếp" : "Mở đơn"}
                    </Link>
                  </div>
                ))}
                {unfinished > unfinishedRecords.length ? (
                  <div className="ds-todo">
                    <Link href={recordListHref("UNFINISHED")} className="ds-link">Xem cả {unfinished} hồ sơ còn dở</Link>
                  </div>
                ) : null}
              </DsPanel>
            ) : null}

            {draftRecords ? (
              <p style={{ margin: 0, color: "var(--ds-muted)", fontSize: 13 }}>
                {draftRecords} hồ sơ chưa công bố; hồ sơ đã ghi đủ sẽ tự công bố khi thu tiền xong.{" "}
                <Link href={recordListHref("DRAFT")} className="ds-link">Xem danh sách</Link>
              </p>
            ) : null}
          </>
        }
        pane={pane}
      />
    </>
  );
}
