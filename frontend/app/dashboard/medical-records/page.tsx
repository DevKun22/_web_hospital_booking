"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  DsButton,
  DsDataTable,
  DsDialog,
  DsField,
  DsInput,
  DsPageHeader,
  DsPanel,
  DsSelect,
  DsStatusPill,
  DsTabs,
  DsTextarea,
  DsToolbar,
  type DsColumn,
  useActionToast,
  useConfirm,
  DsNotice,
} from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { apiRequest } from "@/lib/api";
import { LIMIT } from "@/lib/person-fields";
import { FollowUpFields } from "./follow-up-fields";
import { useAuth } from "@/lib/auth";
import {
  useDashboardMedicalRecord,
  useDashboardMedicalRecordDoctors,
  useDashboardMedicalRecords,
} from "@/lib/dashboard-medical-records-query";
import { useDashboardPrescription } from "@/lib/dashboard-prescriptions-query";
import { formatVietnamDate, getVietnamDateInput } from "@/lib/date";
import { completeExam, recordGapsText } from "@/lib/exam-completion-guard";
import { useDebouncedValue } from "@/lib/use-debounced-value";

import { can } from "@/lib/permissions";
import { useRefreshVisitData } from "@/lib/live-query";
import { queryKeys } from "@/lib/query-keys";
import type { MedicalRecord } from "@/lib/types";
import { LabResultsCard } from "./lab-results-card";
import { PrescriptionSection } from "./prescription-section";
import { ResultFileCard } from "./result-file-card";
import {
  type RecordForm,
  emptyRecordForm,
  statusLabel,
  statusTone,
  doctorName,
  toRecordForm,
  rebaseRecordForm,
  changedFieldLabels,
  keepEditStart,
  buildRecordPayload,
  statusTabs,
  UNFINISHED_TAB,
  textFields,
} from "./record-model";
import { saveRecordChanges } from "./save-record";

// Hồ sơ khám: danh sách rộng cả trang; chọn một hồ sơ thì mở màn khám gần kín màn hình (bệnh án bên trái, đơn thuốc bên phải).
// Ca đang khám thì hồ sơ nháp tự lưu khi ngừng gõ. Ca đã hoàn thành phải bấm Lưu: máy chủ tự công bố hồ sơ đã thu tiền ngay khi
// lưu có kết luận, còn hồ sơ đã công bố thì người khám thấy ngay, nên không được gửi nội dung đang gõ dở.

export default function MedicalRecordsPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  // Trang mở từ liên kết: đúng một hồ sơ (?recordCode=) hoặc một nhóm (?status=); khi đó không giới hạn theo ngày hôm nay.
  const linkedRecordCode = searchParams.get("recordCode")?.trim().toUpperCase() ?? "";
  const linkedStatus = statusTabs.find((tab) => tab.id && tab.id === searchParams.get("status"))?.id ?? "";
  const [status, setStatus] = useState(linkedStatus);
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(linkedRecordCode || linkedStatus ? "" : getVietnamDateInput());
  const [recordCode, setRecordCode] = useState(linkedRecordCode);
  // Gõ đến đâu lọc đến đó (chờ ngừng gõ một chút rồi mới gọi máy chủ).
  const appliedRecordCode = useDebouncedValue(recordCode.trim());
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [uploadingRecordFile, setUploadingRecordFile] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedSnapshot, setSelected] = useState<MedicalRecord | null>(null);
  const [recordForm, setRecordForm] = useState<RecordForm>(emptyRecordForm);
  const [chosenPrescriptionId, setChosenPrescriptionId] = useState<string | undefined>(undefined);

  const canArchive = can(user, "record.archive");
  const isDoctor = user?.role === "DOCTOR";
  const canCreatePrescription = can(user, "prescription.write");
  const canEdit = can(user, "record.edit");

  const query = useMemo(
    () => ({
      status: status && status !== UNFINISHED_TAB ? status : undefined,
      view: status === UNFINISHED_TAB ? UNFINISHED_TAB : undefined,
      doctorId: isDoctor ? undefined : doctorId || undefined,
      date: date || undefined,
      q: appliedRecordCode || undefined,
      page,
      limit: 20,
    }),
    [appliedRecordCode, date, doctorId, isDoctor, page, status],
  );
  const doctorQuery = useMemo(() => ({ limit: 100 }), []);
  const recordsQuery = useDashboardMedicalRecords(query);
  const doctorsQuery = useDashboardMedicalRecordDoctors(doctorQuery, !isDoctor && can(user, "catalog.view"));
  const selectedRecordQuery = useDashboardMedicalRecord(selectedSnapshot?.id);
  const loading = recordsQuery.isLoading;
  const records = recordsQuery.data?.items ?? [];
  const doctors = doctorsQuery.data?.items ?? [];
  const pagination = recordsQuery.data?.pagination ?? { page, limit: 20, total: 0, totalPages: 1 };
  const selected = selectedRecordQuery.data ?? selectedSnapshot;
  // Đơn thuốc của hồ sơ đang mở, soạn ngay trong khung hồ sơ (không phải sang trang Đơn thuốc).
  // Một hồ sơ có thể có nhiều đơn (đơn chính và các đơn bổ sung): mặc định mở đơn nháp, không có thì mở đơn mới nhất.
  const prescriptions = selected?.prescriptions ?? [];
  const defaultPrescriptionId = prescriptions.find((item) => item.status === "DRAFT")?.id ?? prescriptions[prescriptions.length - 1]?.id;
  const activePrescriptionId = prescriptions.some((item) => item.id === chosenPrescriptionId) ? chosenPrescriptionId : defaultPrescriptionId;
  const hasDraftPrescription = prescriptions.some((item) => item.status === "DRAFT");
  // Không có quyền xem đơn thuốc: máy chủ đã bỏ đơn khỏi hồ sơ, giao diện không gọi API đơn thuốc (tránh 403 và banner lỗi vô cớ).
  const canViewPrescriptions = selected?.prescriptionAccess !== false;
  const prescriptionQuery = useDashboardPrescription(canViewPrescriptions ? activePrescriptionId : undefined);
  const prescription = prescriptionQuery.data ?? null;
  const queryError = recordsQuery.error || doctorsQuery.error || selectedRecordQuery.error || prescriptionQuery.error;
  const queryErrorMessage = queryError ? (queryError instanceof Error ? queryError.message : "Không tải được dữ liệu hồ sơ khám") : "";
  // Kết quả thao tác hiện thành thông báo nổi ngay chỗ đang làm việc (không nằm ở đầu trang).
  useActionToast({ notice, error, clear: () => { setNotice(""); setError(""); } });

  // Mở từ liên kết (?recordCode=MÃ HỒ SƠ hoặc MÃ LỊCH): lọc đúng hồ sơ đó và mở sẵn khung làm việc.
  const [openedLink, setOpenedLink] = useState("");
  useEffect(() => {
    if (!linkedRecordCode) return;

    const timeoutId = window.setTimeout(() => {
      setRecordCode(linkedRecordCode);
      setDate("");
      setPage(1);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [linkedRecordCode]);

  useEffect(() => {
    if (!notice && !error) return;
    const timeoutId = window.setTimeout(() => {
      setNotice("");
      setError("");
    }, 4500);
    return () => window.clearTimeout(timeoutId);
  }, [error, notice]);

  const invalidateMedicalRecords = useRefreshVisitData();

  // Hồ sơ được tải lại định kỳ và sau mỗi thao tác. Ô chưa sửa nhận nội dung mới từ máy chủ, ô đang gõ dở giữ nguyên;
  // thiếu bước này thì bản tự lưu sẽ ghi đè nội dung mới bằng chữ cũ.
  const [formBase, setFormBase] = useState<MedicalRecord | null>(null);
  const [editStart, setEditStart] = useState<Partial<RecordForm>>({});
  const [sentForm, setSentForm] = useState<RecordForm | null>(null);
  if (selected !== formBase) {
    setFormBase(selected);
    if (selected) {
      const fresh = toRecordForm(selected);
      setEditStart(formBase?.id === selected.id ? keepEditStart(editStart, recordForm, toRecordForm(formBase), fresh, sentForm) : {});
      setRecordForm((current) => (formBase?.id === selected.id ? rebaseRecordForm(current, toRecordForm(formBase), fresh) : fresh));
    }
  }

  const refreshSelectedRecord = (id: string) => queryClient.refetchQueries({ queryKey: queryKeys.dashboardMedicalRecord(id) });

  // Máy chủ vừa trả bản mới sau khi lưu: bỏ lượt tải đang bay (có thể mang nội dung cũ) rồi mới ghi vào.
  const storeRecord = async (updated: MedicalRecord) => {
    const queryKey = queryKeys.dashboardMedicalRecord(updated.id);
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, updated);
    setSelected(updated);
  };

  const sendChanges = (record: MedicalRecord) => {
    setSentForm(recordForm);
    return saveRecordChanges(record, recordForm, editStart, confirm);
  };

  const openDetail = (record: MedicalRecord) => {
    setSelected(record);
  };

  const [rxPending, setRxPending] = useState(false);
  const onRxPending = useCallback((value: boolean) => setRxPending(value), []);
  const [examTab, setExamTab] = useState(searchParams.get("part") === "rx" ? "rx" : "record");
  const [autoFailed, setAutoFailed] = useState("");

  useEffect(() => {
    if (!linkedRecordCode || openedLink === linkedRecordCode) return;
    const match = records.find((record) => record.recordCode.toUpperCase() === linkedRecordCode || record.appointment.bookingCode.toUpperCase() === linkedRecordCode);
    if (!match) return;
    const timeoutId = window.setTimeout(() => {
      setOpenedLink(linkedRecordCode);
      openDetail(match);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  });

  // So theo dữ liệu gửi đi: khoảng trắng thừa ở cuối không tính là thay đổi (máy chủ lưu bản đã cắt gọn).
  const payloadText = JSON.stringify(buildRecordPayload(recordForm));
  const dirty = Boolean(selected) && payloadText !== JSON.stringify(buildRecordPayload(selected ? toRecordForm(selected) : emptyRecordForm));
  const autoSaves = canEdit && selected?.status === "DRAFT" && selected.appointment.status === "IN_PROGRESS";
  const [saving, setSaving] = useState(false);
  const saveDraft = async () => {
    if (!selected) return false;
    setSaving(true);
    try {
      const updated = await sendChanges(selected);
      await storeRecord(updated);
      setAutoFailed("");
      return true;
    } catch (err) {
      setAutoFailed(payloadText);
      setError(err instanceof Error ? err.message : "Không tự lưu được hồ sơ khám");
      return false;
    } finally {
      setSaving(false);
    }
  };
  const saveDraftRef = useRef(saveDraft);
  useEffect(() => {
    saveDraftRef.current = saveDraft;
  });
  useEffect(() => {
    // Lưu lỗi thì chờ bác sĩ sửa tiếp hoặc bấm Lưu, không gửi lại liên tục.
    if (!autoSaves || !dirty || busy || saving || autoFailed === payloadText) return;
    const timeoutId = window.setTimeout(() => void saveDraftRef.current(), 1500);
    return () => window.clearTimeout(timeoutId);
  }, [autoFailed, autoSaves, busy, dirty, payloadText, saving]);

  const closeDetail = async () => {
    if (rxPending && !(await confirm({ title: "Đóng khi đơn còn phần chưa lưu?", message: "Dòng thuốc chưa đủ cách dùng sẽ không được giữ lại.", confirmLabel: "Vẫn đóng", tone: "danger" }))) return;
    // Tự lưu trước khi đóng; không lưu được (mất mạng, nơi khác vừa sửa) thì hỏi thay vì giữ bác sĩ lại màn này.
    const saved = !dirty || (autoSaves && (await saveDraft()));
    if (!saved && !(await confirm({ title: "Bỏ phần chưa lưu?", confirmLabel: "Bỏ thay đổi", tone: "danger" }))) return;
    setSelected(null);
    setExamTab("record");
    setRxPending(false);
    await invalidateMedicalRecords();
  };

  const saveRecord = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await sendChanges(selected);
      await storeRecord(updated);
      setRecordForm(toRecordForm(updated));
      setNotice("Đã lưu hồ sơ khám");
      await invalidateMedicalRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không cập nhật được hồ sơ khám");
    } finally {
      setBusy(false);
    }
  };

  const simpleRecordAction = async (record: MedicalRecord, path: "/publish" | "/archive", message: string) => {
    // Người khám thấy ngay kết quả (công bố) hoặc không còn thấy (lưu trữ), nên luôn hỏi lại; app cũng hỏi như vậy.
    const missing = record.gaps.length ? `Còn thiếu: ${recordGapsText(record.gaps)}. ` : "";
    const question =
      path === "/publish"
        ? { title: "Công bố hồ sơ?", message: `${missing}Người khám sẽ nhận được thông báo và xem được hồ sơ ngay.`, confirmLabel: "Công bố" }
        : {
            title: "Lưu trữ hồ sơ này?",
            message: record.status === "PUBLISHED" ? "Người khám sẽ không còn thấy kết quả này cho đến khi công bố lại." : "Hồ sơ chuyển sang mục Đã lưu trữ.",
            confirmLabel: "Lưu trữ",
            tone: "danger" as const,
          };
    if (!(await confirm(question))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await apiRequest<MedicalRecord>(`/dashboard/medical-records/${record.id}${path}`, { method: "PATCH" });
      await storeRecord(updated);
      setRecordForm(toRecordForm(updated));
      setNotice(message);
      await invalidateMedicalRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thực hiện được thao tác");
    } finally {
      setBusy(false);
    }
  };

  const createPrescriptionFromRecord = async (record: MedicalRecord) => {
    if (!canCreatePrescription) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const created = await apiRequest<{ id: string }>(`/dashboard/medical-records/${record.id}/prescription`, {
        method: "POST",
        body: { note: null, items: [] },
      });
      setChosenPrescriptionId(created.id);
      await refreshSelectedRecord(record.id);
      setNotice(prescriptions.length > 0 ? "Đã tạo đơn bổ sung (bản nháp)" : "Đã tạo đơn thuốc nháp từ hồ sơ");
      await invalidateMedicalRecords();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được đơn thuốc từ hồ sơ");
    } finally {
      setBusy(false);
    }
  };

  // "Hoàn tất khám": lưu hồ sơ nếu có thay đổi rồi hoàn tất; máy chủ phát hành đơn nháp và lập hóa đơn.
  const finishExam = async () => {
    if (!selected) return;
    if (rxPending) {
      setError("Đơn thuốc còn dòng chưa lưu: điền đủ cách dùng hoặc xóa dòng đó trước khi hoàn tất khám.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let record = selected;
      if (dirty) {
        record = await sendChanges(selected);
        await storeRecord(record);
        setRecordForm(toRecordForm(record));
      }
      if (!(await completeExam(record.appointment, confirm, record.gaps))) return;
      setNotice("Đã hoàn tất khám. Hóa đơn được tạo tự động, người khám sẽ thấy kết quả sau khi thanh toán.");
      await Promise.all([refreshSelectedRecord(record.id), invalidateMedicalRecords()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không hoàn tất được ca khám");
      await invalidateMedicalRecords();
    } finally {
      setBusy(false);
    }
  };

  const reloadAfterLabChange = async () => {
    if (!selected) return;
    await refreshSelectedRecord(selected.id);
    await invalidateMedicalRecords();
  };

  const applyRecordSearch = (event: FormEvent<HTMLFormElement>) => event.preventDefault();

  const draftCount = records.filter((record) => record.status === "DRAFT").length;
  const needPrescription = records.filter((record) => !record.prescriptions?.length && ["IN_PROGRESS", "COMPLETED"].includes(record.appointment.status)).length;

  const tableColumns: DsColumn<MedicalRecord>[] = [
    {
      key: "record",
      header: "Hồ sơ",
      cell: (row) => (
        <div>
          <strong className="ds-mono">{row.recordCode}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.labResults.length} kết quả cận lâm sàng</div>
        </div>
      ),
    },
    {
      key: "patient",
      header: "Người khám",
      cell: (row) => (
        <div>
          <strong>{row.patient.fullName}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.patient.phone || "-"}</div>
        </div>
      ),
    },
    {
      key: "appointment",
      header: "Lịch hẹn",
      cell: (row) => (
        <div>
          <span className="ds-mono">{row.appointment.bookingCode}</span>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{formatVietnamDate(row.appointment.appointmentDate)}</div>
        </div>
      ),
    },
    { key: "doctor", header: "Bác sĩ", cell: (row) => doctorName(row.doctor) },
    { key: "status", header: "Trạng thái", cell: (row) => <DsStatusPill tone={statusTone[row.status]}>{statusLabel[row.status]}</DsStatusPill> },
  ];

  const pager = (
    <div className="ds-pager">
      <span>
        {pagination.total} hồ sơ · trang {pagination.page}/{pagination.totalPages || 1}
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
  );

  const list = (
    <>
      <DsPanel flush>
        <form onSubmit={applyRecordSearch} aria-label="Lọc hồ sơ khám">
          <DsToolbar>
            <div style={{ minWidth: 150, flex: "0 1 160px" }}>
              <VietnamDateInput
                value={date}
                onChange={(value) => {
                  setDate(value);
                  setPage(1);
                }}
                ariaLabel="Ngày lọc hồ sơ khám"
                className="ds-input"
              />
            </div>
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
            <div style={{ minWidth: 150, flex: "1 1 170px" }}>
              <DsInput
                aria-label="Tìm hồ sơ khám"
                value={recordCode}
                onChange={(event) => {
                  setRecordCode(event.target.value);
                  setPage(1);
                }}
                placeholder="Gõ mã hồ sơ, mã lịch hoặc tên để lọc"
              />
            </div>
          </DsToolbar>
        </form>
        <DsTabs
          label="Lọc hồ sơ theo trạng thái"
          items={statusTabs}
          value={status}
          onChange={(id) => {
            setStatus(id);
            // Việc còn dở có thể từ ngày trước, nên không giữ bộ lọc ngày.
            if (id === UNFINISHED_TAB) setDate("");
            setPage(1);
          }}
        />
        <DsDataTable
          caption="Danh sách hồ sơ khám"
          columns={tableColumns}
          rows={records}
          rowKey={(row) => row.id}
          loading={loading}
          emptyTitle="Chưa có hồ sơ phù hợp"
          emptyDescription="Đổi ngày hoặc bộ lọc để xem hồ sơ khác."
          onRowClick={openDetail}
        />
        {pager}
      </DsPanel>
    </>
  );

  const exam = selected ? (
    <DsDialog
      open
      size="xl"
      dismissOnOutsideClick={false}
      onOpenChange={(open) => (open ? undefined : void closeDetail())}
      title={`${selected.patient.fullName} · ${selected.recordCode}`}
      badge={<DsStatusPill tone={statusTone[selected.status]}>{statusLabel[selected.status]}</DsStatusPill>}
      description={`${selected.patient.phone || "-"} · ${selected.appointment.bookingCode} · khám ngày ${formatVietnamDate(selected.appointment.appointmentDate)} · ${doctorName(selected.doctor)} · ${selected.doctor.department.name}`}
      footer={
        <>
          <span className="ds-savebar__msg" aria-live="polite">
            {saving ? "Đang lưu..." : dirty ? <DsStatusPill tone="warn">Chưa lưu: {changedFieldLabels(recordForm, toRecordForm(selected)).join(", ")}</DsStatusPill> : "Mọi thay đổi đã được lưu"}
          </span>
          {canArchive && selected.status !== "ARCHIVED" ? (
            <DsButton variant="ghost" disabled={busy} onClick={() => void simpleRecordAction(selected, "/archive", "Đã lưu trữ hồ sơ")}>
              Lưu trữ
            </DsButton>
          ) : null}
          {selected.status !== "PUBLISHED" && canEdit ? (
            <DsButton
              disabled={busy || dirty || saving}
              title="Hồ sơ tự công bố khi hóa đơn đã thanh toán; bấm đây để công bố sớm hơn"
              onClick={() => void simpleRecordAction(selected, "/publish", "Đã công bố kết quả cho người khám")}
            >
              Công bố kết quả
            </DsButton>
          ) : null}
          <DsButton type="submit" form="record-form" disabled={!dirty || busy || saving || uploadingRecordFile || !canEdit}>
            Lưu hồ sơ
          </DsButton>
          {selected.appointment.status === "IN_PROGRESS" && canEdit && isDoctor ? (
            <DsButton variant="primary" loading={busy} disabled={uploadingRecordFile || saving} onClick={() => void finishExam()}>
              Hoàn tất khám
            </DsButton>
          ) : null}
        </>
      }
    >
      <div className="ds-exam__tabs">
        <DsTabs label="Phần của hồ sơ" items={[{ id: "record", label: "Bệnh án" }, { id: "rx", label: "Đơn thuốc" }]} value={examTab} onChange={setExamTab} />
      </div>
      <div className="ds-exam">
        <div className="ds-exam__col" data-hidden={examTab !== "record"}>
          {selected.appointment.followUpRecord ? (
            <DsNotice tone="info">
              Tái khám theo hẹn từ{" "}
              <a href={`/dashboard/medical-records?recordCode=${selected.appointment.followUpRecord.recordCode}`} target="_blank" rel="noreferrer">
                phiếu {selected.appointment.followUpRecord.recordCode}
              </a>
              , khám ngày {formatVietnamDate(selected.appointment.followUpRecord.appointment.appointmentDate)}
              {selected.appointment.followUpRecord.diagnosis ? `. Chẩn đoán lần trước: ${selected.appointment.followUpRecord.diagnosis}` : ""}
            </DsNotice>
          ) : null}
          <form onSubmit={saveRecord} id="record-form" aria-label="Nội dung chuyên môn" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {textFields.map((field) => (
              <DsField key={field.key} label={field.label} htmlFor={`rf-${field.key}`} hint={field.hint}>
                <DsTextarea
                  id={`rf-${field.key}`}
                  rows={2}
                  maxLength={LIMIT.clinical}
                  value={recordForm[field.key]}
                  disabled={!canEdit}
                  onChange={(event) => setRecordForm((current) => ({ ...current, [field.key]: event.target.value }))}
                  aria-describedby={field.hint ? `rf-${field.key}-hint` : undefined}
                  style={field.internal ? { background: "var(--ds-sunken)" } : undefined}
                />
              </DsField>
            ))}
            <FollowUpFields
              visitDate={selected.appointment.appointmentDate.slice(0, 10)}
              date={recordForm.followUpDate}
              note={recordForm.followUpNote}
              disabled={!canEdit}
              onChange={(patch) => setRecordForm((current) => ({ ...current, ...patch }))}
            />
          </form>

          <LabResultsCard
            key={selected.id}
            recordId={selected.id}
            labResults={selected.labResults}
            canEdit={canEdit}
            onChanged={reloadAfterLabChange}
            onNotice={setNotice}
            onError={setError}
          />

          <ResultFileCard
            recordId={selected.id}
            key={`file-${selected.id}`}
            url={recordForm.resultPdfUrl}
            savedUrl={selected.resultPdfUrl}
            canEdit={canEdit}
            onChange={(url) => setRecordForm((current) => ({ ...current, resultPdfUrl: url }))}
            onBusyChange={setUploadingRecordFile}
          />
        </div>

        <div className="ds-exam__col" data-hidden={examTab !== "rx"}>
          <PrescriptionSection
            record={selected}
            prescriptions={prescriptions}
            activePrescriptionId={activePrescriptionId}
            prescription={prescription}
            canView={canViewPrescriptions}
            canCreate={canCreatePrescription}
            hasDraft={hasDraftPrescription}
            busy={busy}
            onChoose={setChosenPrescriptionId}
            onCreate={() => void createPrescriptionFromRecord(selected)}
            onChanged={() => void refreshSelectedRecord(selected.id)}
            onPendingChange={onRxPending}
          />
        </div>
      </div>
    </DsDialog>
  ) : null;

  return (
    <>
      <DsPageHeader
        title="Hồ sơ khám"
        description={
          isDoctor
            ? `${draftCount} hồ sơ chưa công bố trong danh sách · ${needPrescription} hồ sơ chưa có đơn thuốc`
            : "Theo dõi chẩn đoán, điều trị và kết quả khám của người khám"
        }
      />
      {queryErrorMessage ? <DsNotice tone="bad">{queryErrorMessage}</DsNotice> : null}
      {list}
      {exam}
    </>
  );
}
