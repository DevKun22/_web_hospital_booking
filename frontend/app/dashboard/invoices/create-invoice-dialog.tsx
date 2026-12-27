"use client";

import { FormEvent, useState } from "react";
import {
  DsButton,
  DsEditDialog,
  DsField,
  DsInput,
  DsKeyValue,
  DsNotice,
  DsStatusPill,
} from "@/components/ds";
import { ApiError, apiRequest } from "@/lib/api";
import { useDashboardAppointments } from "@/lib/dashboard-appointments-query";
import { formatVietnamDate } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { InsuranceFields } from "./insurance-fields";
import {
  appointmentDoctorName,
  buildInsurancePayload,
  calculateInsuranceDiscount,
  defaultInsuranceFormFor,
  type InsuranceForm,
} from "./invoice-model";

// Hộp thoại tạo hóa đơn: chọn từ danh sách lịch đã khám xong đang chờ lập hóa đơn (lọc theo tên, SĐT, mã lịch).
// Giữ trạng thái riêng (lịch đã chọn, BHYT) nên mở lần mới luôn sạch,
// trang chỉ cần biết hóa đơn nào vừa được phát hành hoặc đã tồn tại.

export function CreateInvoiceDialog({
  initialCode,
  canUse,
  onClose,
  onIssued,
  onShowInvoiceCode,
  invalidate,
  onError,
}: {
  initialCode: string;
  canUse: boolean;
  onClose: () => void;
  onIssued: (invoice: Invoice, message: string) => void;
  onShowInvoiceCode: (code: string) => void;
  invalidate: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [code, setCode] = useState(initialCode);
  const [search, setSearch] = useState("");
  // Chưa gõ gì thì theo mức hưởng ghi trong mã thẻ của lịch đang chọn.
  const [editedForm, setEditedForm] = useState<InsuranceForm | null>(null);
  const [busy, setBusy] = useState(false);

  const term = useDebouncedValue(search.trim());
  const pendingQuery = useDashboardAppointments(
    { status: "COMPLETED", billingState: "PENDING_INVOICE", q: term || undefined, page: 1, limit: 20 },
    !code && canUse,
  );
  const pending = pendingQuery.data?.items ?? [];
  const normalizedCode = code.trim().toUpperCase();
  const previewQuery = useDashboardAppointments({ bookingCode: normalizedCode || undefined, page: 1, limit: 1 }, Boolean(normalizedCode) && canUse);
  const preview = previewQuery.data?.items[0] ?? null;
  const readyForInvoice = Boolean(preview && preview.status === "COMPLETED" && !preview.invoice);
  const previewSettled = Boolean(normalizedCode) && !previewQuery.isFetching;
  const insuranceForm = editedForm ?? defaultInsuranceFormFor(preview?.insuranceCoverageRate);
  const discount = preview?.insuranceStatus === "VERIFIED" ? calculateInsuranceDiscount(insuranceForm) : 0;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canUse) return;
    setBusy(true);
    try {
      const invoice = await apiRequest<Invoice>(`/dashboard/invoices/appointments/${normalizedCode}`, {
        method: "POST",
        body: preview?.insuranceStatus === "VERIFIED" ? buildInsurancePayload(insuranceForm) : {},
      });
      onIssued(invoice, "Đã phát hành hóa đơn");
      await invalidate();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Hóa đơn vừa được phát hành ở thao tác khác: mở hóa đơn hiện có thay vì báo lỗi.
        try {
          const refreshed = await previewQuery.refetch();
          const existingInvoiceId = refreshed.data?.items[0]?.invoice?.id;
          await invalidate();
          if (existingInvoiceId) {
            const existing = await apiRequest<Invoice>(`/dashboard/invoices/${existingInvoiceId}`);
            onIssued(existing, "Hóa đơn đã được phát hành ở một thao tác khác. Đã mở hóa đơn hiện có.");
            return;
          }
        } catch (recoveryError) {
          onError(recoveryError instanceof Error ? recoveryError.message : "Hóa đơn đã được phát hành nhưng chưa thể tải lại dữ liệu");
          return;
        }
      }
      onError(err instanceof Error ? err.message : "Không tạo được hóa đơn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DsEditDialog size="lg" title="Tạo hóa đơn" onClose={onClose}>
      <form onSubmit={submit} style={{ display: "grid", gap: 12 }} aria-label="Tạo hóa đơn">
        {!normalizedCode ? (
          <>
            <DsField label="Lịch đã khám xong, chờ lập hóa đơn" htmlFor="create-appointment">
              <DsInput id="create-appointment" value={search} placeholder="Gõ tên, số điện thoại hoặc mã lịch để lọc" onChange={(event) => setSearch(event.target.value)} />
            </DsField>
            <div className="ds-card" role="listbox" aria-label="Lịch chờ lập hóa đơn" style={{ maxHeight: 280, overflowY: "auto" }}>
              {pending.map((appointment) => (
                <button key={appointment.id} type="button" role="option" aria-selected={false} className="ds-listrow" onClick={() => setCode(appointment.bookingCode)}>
                  <span className="ds-listrow__main">
                    <strong>{appointment.patientName}</strong>
                    <small>
                      {formatVietnamDate(appointment.appointmentDate)} {appointment.startTime} · {appointment.bookingCode} · {appointment.patientPhone}
                    </small>
                  </span>
                  <span>{formatCurrency(appointment.estimatedPrice + appointment.serviceFee)}</span>
                </button>
              ))}
              {!pending.length ? (
                <p style={{ margin: 0, padding: 14, color: "var(--ds-muted)" }}>{pendingQuery.isLoading ? "Đang tải..." : "Không có lịch nào chờ lập hóa đơn."}</p>
              ) : null}
            </div>
          </>
        ) : (
          <DsButton variant="ghost" onClick={() => { setCode(""); setEditedForm(null); }} style={{ justifySelf: "start" }}>
            Chọn lịch khác
          </DsButton>
        )}
        {normalizedCode && previewQuery.isFetching ? <p className="ds-hint">Đang kiểm tra lịch hẹn...</p> : null}
        {previewQuery.error ? (
          <DsNotice tone="bad">{previewQuery.error instanceof Error ? previewQuery.error.message : "Không tải được lịch hẹn"}</DsNotice>
        ) : null}
        {previewSettled ? (
          preview ? (
            <div className="ds-card">
              <div className="ds-card__head">
                <h3>{preview.patientName}</h3>
                <DsStatusPill tone={readyForInvoice ? "good" : "warn"}>
                  {preview.invoice ? "Đã có hóa đơn" : preview.status === "COMPLETED" ? "Sẵn sàng phát hành" : "Chưa hoàn tất khám"}
                </DsStatusPill>
              </div>
              <div className="ds-card__body">
                <DsKeyValue
                  items={[
                    { label: "Lịch hẹn", value: `${preview.bookingCode} · ${preview.patientPhone}` },
                    { label: "Dịch vụ", value: preview.package?.name || preview.department.name },
                    { label: "Bác sĩ", value: appointmentDoctorName(preview) },
                    { label: "Giá khám", value: formatCurrency(preview.estimatedPrice) },
                    { label: "Phí dịch vụ", value: formatCurrency(preview.serviceFee) },
                    { label: "BHYT", value: preview.hasBHYT ? preview.healthInsuranceCode || "Có đăng ký BHYT" : "Không sử dụng" },
                    { label: "Tổng trước giảm trừ", value: <strong>{formatCurrency(preview.estimatedPrice + preview.serviceFee)}</strong> },
                  ]}
                />
                {preview.invoice ? (
                  <DsButton onClick={() => onShowInvoiceCode(preview.invoice?.invoiceCode || "")}>
                    Mở hóa đơn {preview.invoice.invoiceCode}
                  </DsButton>
                ) : null}
              </div>
            </div>
          ) : (
            <DsNotice tone="bad">Không tìm thấy lịch hẹn có mã {normalizedCode}.</DsNotice>
          )
        ) : null}
        {readyForInvoice ? (
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Tính BHYT</h3>
            </div>
            <div className="ds-card__body">
              <InsuranceFields idPrefix="create" appointment={preview} form={insuranceForm} onChange={setEditedForm} />
              <DsKeyValue items={[{ label: "Giảm BHYT dự kiến", value: <strong>{formatCurrency(discount)}</strong> }]} />
            </div>
          </div>
        ) : null}
        <div className="ds-form-actions" style={{ alignItems: "center" }}>
          {!readyForInvoice ? <span className="ds-hint">Chọn một lịch hẹn chờ lập hóa đơn.</span> : null}
          <DsButton onClick={onClose}>Hủy</DsButton>
          <DsButton type="submit" variant="primary" disabled={busy || !readyForInvoice}>
            {busy ? "Đang phát hành..." : "Phát hành hóa đơn"}
          </DsButton>
        </div>
      </form>
    </DsEditDialog>
  );
}
