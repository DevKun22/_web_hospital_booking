"use client";

import { WorkTiles } from "@/components/dashboard/work-tiles";
import { useWorkCounts } from "@/lib/use-work-counts";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DsButton,
  DsDataTable,
  DsInput,
  DsKeyValue,
  DsPageHeader,
  DsPane,
  DsPanel,
  DsSelect,
  DsSplit,
  DsStatusPill,
  DsTabs,
  DsToolbar,
  type DsColumn,
  useActionToast,
  useConfirm,
  DsNotice,
} from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { hasAppointmentStarted } from "@/lib/appointment-time";
import { appointmentStatusLabel, appointmentStatusTone } from "@/lib/appointment-status";
import { apiRequest } from "@/lib/api";
import { useListViewFromLink, useOpenFromLink } from "@/lib/use-open-from-link";
import { useVisitCodeScan } from "@/lib/use-visit-code-scan";
import { completeExam } from "@/lib/exam-completion-guard";
import { examRecordHref } from "@/lib/exam-navigation";
import { useAuth } from "@/lib/auth";
import {
  useDashboardAppointment,
  useDashboardAppointmentDoctors,
  useDashboardAppointments,
} from "@/lib/dashboard-appointments-query";
import { formatVietnamDate, formatVietnamDateTime } from "@/lib/date";
import { can } from "@/lib/permissions";
import { formatCurrency } from "@/lib/format";
import { useQueryClient } from "@tanstack/react-query";
import { showUpdatedItem, useRefreshVisitData } from "@/lib/live-query";
import type { Appointment } from "@/lib/types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { CancelAppointmentDialog } from "./cancel-appointment-dialog";
import { InsuranceCheckDialog } from "./insurance-check-dialog";
import { PatientInfoDialog } from "./patient-info-dialog";
import { RescheduleDialog } from "./reschedule-dialog";
import {
  today,
  doctorName,
  isCancelled,
  canEditPatientInfoStatus,
  insuranceCheckNote,
  insuranceStatusDisplay,
  otherStatuses,
  ACTIVE_TAB,
  NEW_TAB,
  PENDING_INVOICE_TAB,
  dayGroupLabel,
  freshBookingLabel,
  mainStatusTabs,
} from "./appointment-model";

// Lịch hẹn: ô việc cần làm trên cùng, danh sách tô vạch màu theo trạng thái; chọn một lịch thì hộp thoại gom thông tin người khám,
// thanh toán và các thao tác (xác nhận, tiếp nhận, đổi lịch, hủy, cập nhật thông tin tiếp nhận).

export default function AppointmentsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const confirm = useConfirm();
  const [status, setStatus] = useState(ACTIVE_TAB);
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  // Dòng đang xử lý: nút ở các dòng khác chỉ khóa, không quay spinner.
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedSnapshot, setSelected] = useState<Appointment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [editingPatientInfo, setEditingPatientInfo] = useState(false);

  const canStaffActions = can(user, "appointment.front_desk");
  const canStartExam = can(user, "appointment.exam_start");
  const canFinishExam = can(user, "appointment.exam_finish");
  const isDoctor = user?.role === "DOCTOR";

  // Gõ đến đâu lọc đến đó (chờ ngừng gõ một chút rồi mới gọi máy chủ).
  const term = useDebouncedValue(search.trim());

  const activeView = status === ACTIVE_TAB;
  const invoiceQueue = status === PENDING_INVOICE_TAB;
  const newView = status === NEW_TAB;
  // Dòng vừa mở được tô màu, để đóng hộp thoại vẫn thấy lịch đó ở đâu.
  const [openedId, setOpenedId] = useState("");
  // Lịch mở bằng quét mã: nếu hẹn ngày khác thì không đưa nút tiếp nhận, tránh tiếp nhận nhầm ngày.
  const [scannedId, setScannedId] = useState("");
  const work = useWorkCounts(user);
  const query = useMemo(
    () => ({
      status: activeView || newView ? undefined : invoiceQueue ? "COMPLETED" : status || undefined,
      billingState: invoiceQueue ? ("PENDING_INVOICE" as const) : undefined,
      view: activeView ? ("ACTIVE" as const) : undefined,
      sort: newView ? ("created" as const) : undefined,
      doctorId: isDoctor ? undefined : doctorId || undefined,
      date: activeView || newView ? undefined : date || undefined,
      q: term || undefined,
      page,
      limit: 20,
    }),
    [activeView, date, doctorId, invoiceQueue, isDoctor, newView, page, status, term],
  );
  const doctorQuery = useMemo(() => ({ limit: 100 }), []);
  const appointmentsQuery = useDashboardAppointments(query);
  const doctorsQuery = useDashboardAppointmentDoctors(doctorQuery, !isDoctor && can(user, "catalog.view"));
  const loading = appointmentsQuery.isLoading;
  const appointments = appointmentsQuery.data?.items ?? [];
  const doctors = doctorsQuery.data?.items ?? [];
  const selectedQuery = useDashboardAppointment(selectedSnapshot?.id);
  const selected = selectedQuery.data ?? selectedSnapshot;
  const [checkingInsurance, setCheckingInsurance] = useState(false);
  const canCheckInsurance =
    canStaffActions && Boolean(selected && canEditPatientInfoStatus(selected.status) && !["PAID", "REFUNDED"].includes(selected.invoice?.status ?? ""));
  const canEditSelectedPatientInfo =
    canStaffActions && Boolean(selected) && !selected?.invoice && Boolean(selected && canEditPatientInfoStatus(selected.status));
  const pagination = appointmentsQuery.data?.pagination ?? { page, limit: 20, total: 0, totalPages: 1 };
  const queryError = appointmentsQuery.error || doctorsQuery.error || selectedQuery.error;
  const queryErrorMessage = queryError ? (queryError instanceof Error ? queryError.message : "Không tải được dữ liệu lịch hẹn") : "";
  // Kết quả thao tác hiện thành thông báo nổi ngay chỗ đang làm việc (không nằm ở đầu trang).
  useActionToast({ notice, error, clear: () => { setNotice(""); setError(""); } });

  const queryClient = useQueryClient();
  const invalidateAppointments = useRefreshVisitData();

  useEffect(() => {
    if (!notice && !error) return;
    const timeoutId = window.setTimeout(() => {
      setNotice("");
      setError("");
    }, 4500);
    return () => window.clearTimeout(timeoutId);
  }, [error, notice]);

  const resetEditors = () => {
    setEditingPatientInfo(false);
    setCancelTarget(null);
    setRescheduleTarget(null);
  };

  const openDetail = (appointment: Appointment) => {
    setScannedId("");
    setOpenedId(appointment.id);
    setSelected(appointment);
    resetEditors();
    setError("");
    setNotice("");
  };

  const closeDetail = () => {
    setSelected(null);
    resetEditors();
  };

  useOpenFromLink<Appointment>("/dashboard/appointments", openDetail, setError);
  useListViewFromLink((view) => {
    setStatus(view.queue);
    setDate(view.date);
    setPage(1);
  });

  const { input: scanInput, submit: submitScan } = useVisitCodeScan<Appointment>({
    find: async (code) => {
      const found = await apiRequest<{ items: Appointment[] }>("/dashboard/appointments", { query: { q: code, limit: 5 } });
      return found.items.find((item) => item.bookingCode.toUpperCase() === code) ?? null;
    },
    open: (item) => {
      openDetail(item);
      setScannedId(item.id);
    },
    missing: "Không tìm thấy mã khám này. Hãy tìm bằng tên hoặc số điện thoại.",
    clear: () => setSearch(""),
    onError: setError,
  });

  const resetFilters = () => {
    setStatus(ACTIVE_TAB);
    setDoctorId("");
    setDate("");
    setSearch("");
    setPage(1);
  };

  const runAction = async (appointment: Appointment, path: string, message: string, body?: unknown) => {
    setBusy(true);
    setBusyId(appointment.id);
    setError("");
    setNotice("");
    try {
      const updated =
        path === "/complete"
          ? await completeExam(appointment, confirm)
          : await apiRequest<Appointment>(`/dashboard/appointments/${appointment.id}${path}`, { method: "PATCH", body });
      if (!updated) return false;
      setSelected(updated);
      showUpdatedItem(queryClient, ["dashboard", "appointments"], updated);
      setNotice(message);
      await invalidateAppointments();
      // Bác sĩ bắt đầu khám thì vào thẳng hồ sơ khám của ca đó.
      if (path === "/start" && isDoctor) router.push(examRecordHref(appointment.bookingCode));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thực hiện được thao tác");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const startPatientInfoEdit = () => {
    setCancelTarget(null);
    setRescheduleTarget(null);
    setEditingPatientInfo(true);
  };

  const startCancel = (appointment: Appointment) => {
    setEditingPatientInfo(false);
    setRescheduleTarget(null);
    setCancelTarget(appointment);
    setError("");
  };

  const startReschedule = (appointment: Appointment) => {
    setEditingPatientInfo(false);
    setCancelTarget(null);
    setRescheduleTarget(appointment);
    setError("");
  };

  // Bước tiếp theo của quy trình ứng với trạng thái hiện tại (hiện cả ở dòng danh sách lẫn trong khung chi tiết).
  const nextStep = (appointment: Appointment) => {
    if (canStaffActions && appointment.status === "PENDING_CONFIRM") return { label: "Xác nhận", path: "/confirm", message: "Đã xác nhận lịch" };
    if (canStaffActions && appointment.status === "CONFIRMED") return { label: "Tiếp nhận", path: "/check-in", message: "Đã tiếp nhận người khám" };
    if (canStartExam && appointment.status === "CHECKED_IN") return { label: "Bắt đầu khám", path: "/start", message: "Đã bắt đầu khám" };
    if (canFinishExam && appointment.status === "IN_PROGRESS") return { label: "Hoàn tất khám", path: "/complete", message: "Đã hoàn tất khám" };
    return null;
  };

  const invoiceHref = (appointment: Appointment) =>
    appointment.invoice
      ? `/dashboard/invoices?invoiceCode=${appointment.invoice.invoiceCode}`
      : `/dashboard/invoices?appointment=${appointment.bookingCode}`;

  // Hóa đơn tự tạo khi hoàn thành khám nên không còn tab "Chờ lập hóa đơn".
  const tabValue = status === "" ? "all" : status;
  const changeTab = (id: string) => {
    setPage(1);
    setStatus(id === "all" ? "" : id);
  };

  const columns: DsColumn<Appointment>[] = [
    {
      key: "time",
      header: "Thời gian",
      cell: (row) => (
        <div>
          <strong>{formatVietnamDate(row.appointmentDate)}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
            {row.startTime} - {row.endTime}
            {row.queueNumber ? ` · số ${row.queueNumber}` : ""}
          </div>
        </div>
      ),
    },
    {
      key: "patient",
      header: "Người khám",
      cell: (row) => (
        <div>
          <strong>{row.patientName}</strong>{" "}
          {freshBookingLabel(row) ? <DsStatusPill tone="info">{freshBookingLabel(row)}</DsStatusPill> : null}
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
            {row.patientPhone} · <span className="ds-mono">{row.bookingCode}</span>
          </div>
          {newView && row.createdAt ? <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>Đặt lúc {formatVietnamDateTime(row.createdAt)}</div> : null}
        </div>
      ),
    },
    {
      key: "doctor",
      header: "Bác sĩ / dịch vụ",
      cell: (row) => (
        <div>
          <span>{doctorName(row.doctor)}</span>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.package?.name || row.department.name}</div>
        </div>
      ),
    },
    { key: "status", header: "Trạng thái", cell: (row) => <DsStatusPill tone={appointmentStatusTone(row.status)}>{appointmentStatusLabel[row.status]}</DsStatusPill> },
    {
      key: "action",
      header: "Bước tiếp",
      align: "num",
      cell: (row) => {
        const step = nextStep(row);
        if (step) {
          return (
            <DsButton
              disabled={busy}
              loading={busy && busyId === row.id}
              onClick={(event) => {
                event.stopPropagation();
                void runAction(row, step.path, step.message);
              }}
            >
              {step.label}
            </DsButton>
          );
        }
        if (canStaffActions && row.status === "COMPLETED") {
          return (
            <Link href={invoiceHref(row)} className="ds-btn" onClick={(event) => event.stopPropagation()}>
              {row.invoice ? "Hóa đơn" : "Tạo hóa đơn"}
            </Link>
          );
        }
        return null;
      },
    },
  ];

  const list = (
    <DsPanel flush>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submitScan(search);
        }}
        aria-label="Lọc lịch hẹn"
      >
        <DsToolbar>
          <div style={{ minWidth: 170, flex: "1 1 200px", order: -2 }}>
            <DsInput
              ref={scanInput}
              aria-label="Tìm lịch hẹn"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Quét mã khám, hoặc gõ SĐT, tên"
            />
          </div>
          {!activeView && !newView ? (
            <>
          <div style={{ minWidth: 150, flex: "0 1 170px" }}>
            <VietnamDateInput
              value={date}
              onChange={(value) => {
                setDate(value);
                setPage(1);
              }}
              ariaLabel="Ngày lọc lịch hẹn"
              className="ds-input"
            />
          </div>
          <DsButton
            variant="ghost"
            onClick={() => {
              setDate(today());
              setPage(1);
            }}
          >
            Hôm nay
          </DsButton>
          {date ? (
            <DsButton
              variant="ghost"
              onClick={() => {
                setDate("");
                setPage(1);
              }}
            >
              Mọi ngày
            </DsButton>
          ) : null}
            </>
          ) : null}
          {!isDoctor ? (
            <div style={{ minWidth: 160, flex: "1 1 180px" }}>
              <DsSelect
                aria-label="Lọc theo bác sĩ"
                value={doctorId}
                onChange={(event) => {
                  setDoctorId(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả bác sĩ</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>
                    {doctorName(doctor)}
                  </option>
                ))}
              </DsSelect>
            </div>
          ) : null}
          <div style={{ minWidth: 150, flex: "0 1 170px" }}>
            <DsSelect
              aria-label="Trạng thái khác"
              value={otherStatuses.some((item) => item.value === status) ? status : ""}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Trạng thái khác</option>
              {otherStatuses.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </DsSelect>
          </div>
          <DsButton variant="ghost" onClick={resetFilters}>
            Đặt lại
          </DsButton>
        </DsToolbar>
      </form>
      <DsTabs label="Lọc lịch hẹn theo trạng thái" items={mainStatusTabs} value={tabValue} onChange={changeTab} />
      <DsDataTable
        caption="Danh sách lịch hẹn"
        columns={columns}
        rows={appointments}
        rowKey={(row) => row.id}
        loading={loading}
        emptyTitle="Chưa có lịch hẹn phù hợp"
        emptyDescription="Thử đổi ngày, trạng thái hoặc đặt lại bộ lọc."
        onRowClick={openDetail}
        selectedKey={openedId}
        groupLabel={newView || date ? undefined : (row) => dayGroupLabel(row, activeView)}
        rowTone={(row) => appointmentStatusTone(row.status)}
      />
      <div className="ds-pager">
        <span>
          {pagination.total} lịch · trang {pagination.page}/{pagination.totalPages || 1}
        </span>
        <span style={{ display: "flex", gap: 8 }}>
          <DsButton disabled={page <= 1} onClick={() => setPage((current) => Math.max(current - 1, 1))}>
            Trước
          </DsButton>
          <DsButton disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
            Sau
          </DsButton>
        </span>
      </div>
    </DsPanel>
  );

  const scannedOtherDay = Boolean(selected) && selected?.id === scannedId && selected.status === "CONFIRMED" && selected.appointmentDate.slice(0, 10) !== today();

  const pane = selected ? (
    <DsPane
      wide
      bodyClassName="ds-pane__body ds-pane__body--flush"
      title={`${selected.bookingCode} · ${selected.patientName}`}
      badge={<DsStatusPill tone={appointmentStatusTone(selected.status)}>{appointmentStatusLabel[selected.status]}</DsStatusPill>}
      onClose={closeDetail}
    >
      <div style={{ padding: "12px 16px 0", color: "var(--ds-muted)", fontSize: 13 }}>
        {formatVietnamDate(selected.appointmentDate)} · {selected.startTime} - {selected.endTime}{selected.queueNumber ? ` · số ${selected.queueNumber}` : ""} · {doctorName(selected.doctor)} · {selected.department.name} ·{" "}
        {selected.package?.name || "Khám bác sĩ"}
        {selected.createdAt ? ` · đặt lúc ${formatVietnamDateTime(selected.createdAt)}` : ""}
      </div>

      {scannedOtherDay ? (
        <div style={{ padding: "12px 16px 0" }}>
          <DsNotice tone="warn">Lịch này hẹn ngày {formatVietnamDate(selected.appointmentDate)}, không phải hôm nay. Kiểm tra lại với người khám trước khi tiếp nhận.</DsNotice>
        </div>
      ) : selected.id === scannedId && selected.status === "CONFIRMED" ? (
        <div style={{ padding: "12px 16px 0" }}>
          <DsNotice>Hỏi lại họ tên và số điện thoại trước khi tiếp nhận.</DsNotice>
        </div>
      ) : null}

      {!isCancelled(selected.status) ? (
        <div className="ds-savebar" style={{ borderTop: 0, position: "static", paddingTop: 12 }}>
          {(() => {
            const step = scannedOtherDay ? null : nextStep(selected);
            return step ? (
              <DsButton variant="primary" loading={busy} onClick={() => void runAction(selected, step.path, step.message)}>
                {step.label}
              </DsButton>
            ) : null;
          })()}
          {canStaffActions && selected.status === "COMPLETED" ? (
            <Link href={invoiceHref(selected)} className="ds-btn">
              {selected.invoice ? "Mở hóa đơn" : "Tạo hóa đơn"}
            </Link>
          ) : null}
          {can(user, "record.view") && ["IN_PROGRESS", "COMPLETED"].includes(selected.status) ? (
            <Link href={examRecordHref(selected.bookingCode)} className="ds-btn">
              Hồ sơ khám
            </Link>
          ) : null}
          {canStaffActions && selected.status === "CONFIRMED" ? (
            <DsButton loading={busy} onClick={() => startReschedule(selected)}>
              Đổi lịch
            </DsButton>
          ) : null}
          {canStaffActions && selected.status === "CONFIRMED" && hasAppointmentStarted(selected) ? (
            <DsButton loading={busy} onClick={() => void runAction(selected, "/no-show", "Đã ghi nhận không đến khám")}>
              Không đến khám
            </DsButton>
          ) : null}
          <span style={{ flex: 1 }} />
          {can(user, "appointment.cancel") && selected.status !== "PENDING_OTP" && selected.status !== "COMPLETED" && (user?.role === "ADMIN" || selected.status !== "IN_PROGRESS") ? (
            <DsButton variant="ghost" loading={busy} onClick={() => startCancel(selected)}>
              Hủy lịch
            </DsButton>
          ) : null}
        </div>
      ) : null}

      <div className="ds-editor">
        <div className="ds-editor__col">
          {cancelTarget?.id === selected.id ? (
            <CancelAppointmentDialog
              busy={busy}
              onClose={() => setCancelTarget(null)}
              onConfirm={(reason) => runAction(cancelTarget, "/cancel", "Đã hủy lịch hẹn", { reason })}
            />
          ) : null}

          {rescheduleTarget?.id === selected.id ? (
            <RescheduleDialog
              appointment={rescheduleTarget}
              onClose={() => setRescheduleTarget(null)}
              onRescheduled={setSelected}
              onNotice={setNotice}
              onError={setError}
              invalidate={invalidateAppointments}
            />
          ) : null}

          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Người khám</h3>
              {canEditSelectedPatientInfo && !editingPatientInfo ? <DsButton onClick={startPatientInfoEdit}>Cập nhật tiếp nhận</DsButton> : null}
            </div>
            <div className="ds-card__body">
              <DsKeyValue
                items={[
                  { label: "Họ tên", value: selected.patientName },
                  { label: "Điện thoại", value: selected.patientPhone },
                  { label: "Email", value: selected.patientEmail || "-" },
                  {
                    label: "BHYT",
                    value: (
                      <span style={{ display: "grid", gap: 6, justifyItems: "start" }}>
                        <span style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                          {selected.hasBHYT ? selected.healthInsuranceCode || "Chưa có mã" : null}
                          <DsStatusPill tone={insuranceStatusDisplay[selected.insuranceStatus ?? "NONE"].tone}>{insuranceStatusDisplay[selected.insuranceStatus ?? "NONE"].label}</DsStatusPill>
                        </span>
                        {insuranceCheckNote(selected) ? <small className="ds-hint">{insuranceCheckNote(selected)}</small> : null}
                        {canCheckInsurance ? <DsButton onClick={() => setCheckingInsurance(true)}>{selected.insuranceCheckedAt ? "Đối chiếu lại" : "Đối chiếu thẻ"}</DsButton> : null}
                      </span>
                    ),
                  },
                  { label: "Lý do khám", value: selected.reason || "Không có lý do khám" },
                ]}
              />
              <DsKeyValue
                items={[
                  { label: "Dị ứng", value: selected.allergies || "-" },
                  { label: "Tiền sử", value: selected.medicalHistory || "-" },
                  { label: "Gia đình", value: selected.familyHistory || "-" },
                ]}
              />
            </div>
          </div>

          {checkingInsurance && canCheckInsurance ? (
            <InsuranceCheckDialog
              key={selected.id}
              appointment={selected}
              onClose={() => setCheckingInsurance(false)}
              onSaved={setSelected}
              onNotice={setNotice}
              invalidate={invalidateAppointments}
            />
          ) : null}
          {editingPatientInfo && canEditSelectedPatientInfo ? (
            <PatientInfoDialog
              appointment={selected}
              onClose={() => setEditingPatientInfo(false)}
              onSaved={setSelected}
              onNotice={setNotice}
              onError={setError}
              invalidate={invalidateAppointments}
            />
          ) : null}
        </div>

        {canStaffActions || can(user, "invoice.view") ? (
        <div className="ds-editor__col">
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Thanh toán</h3>
              {selected.invoice ? <DsStatusPill tone="good">Đã có hóa đơn</DsStatusPill> : null}
            </div>
            <div className="ds-card__body">
              <DsKeyValue
                items={[
                  { label: "Giá dịch vụ", value: formatCurrency(selected.estimatedPrice) },
                  { label: "Phí dịch vụ", value: formatCurrency(selected.serviceFee) },
                  { label: "Giảm trừ BHYT", value: `- ${formatCurrency(selected.bhytDiscount)}` },
                  { label: "Thành tiền", value: <strong>{formatCurrency(selected.finalAmount)}</strong> },
                ]}
              />
            </div>
          </div>
        </div>
        ) : null}
      </div>
    </DsPane>
  ) : null;

  return (
    <>
      <DsPageHeader
        title="Lịch hẹn"
        description={
          isDoctor
            ? "Lịch khám của bạn; ca đang khám hoặc đã khám mở được hồ sơ ngay"
            : "Tìm kiếm, tiếp nhận và điều phối lịch hẹn theo một quy trình thống nhất"
        }
      />
      <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
      </div>
      {queryErrorMessage ? <DsNotice tone="bad">{queryErrorMessage}</DsNotice> : null}
      <WorkTiles
        label="Việc cần làm"
        value={status}
        onSelect={(id) => {
          // Bấm lại ô đang chọn thì về hàng đợi mặc định.
          setStatus(status === id ? ACTIVE_TAB : id);
          setDate("");
          setPage(1);
        }}
        tiles={[
          // Xác nhận và tiếp nhận là việc của quầy; bác sĩ chỉ cần biết ai đã đến và ai đang khám.
          ...(canStaffActions
            ? [
                { id: "PENDING_CONFIRM", label: "Chờ xác nhận", count: work.pendingConfirm, tone: "warn" as const },
                { id: "CONFIRMED", label: "Chờ tiếp nhận", count: work.confirmed, tone: "info" as const },
              ]
            : [{ id: "CHECKED_IN", label: "Đã đến, chờ khám", count: work.checkedIn, tone: "warn" as const }]),
          { id: "IN_PROGRESS", label: "Đang khám", count: work.inProgress, tone: "info" },
          ...(can(user, "invoice.view") ? [{ id: PENDING_INVOICE_TAB, label: "Chờ lập hóa đơn", count: work.pendingInvoice, tone: "warn" as const }] : []),
        ]}
      />
      <DsSplit list={list} pane={pane} />
    </>
  );
}
