"use client";

import { useState } from "react";
import { DsButton, DsEditDialog, DsField, DsInput, DsKeyValue, DsNotice, DsSelect } from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { apiRequest } from "@/lib/api";
import { formatVietnamDate, toVietnamDateTimeInput } from "@/lib/date";
import { insuranceCodeError } from "@/lib/health-insurance";
import type { Appointment } from "@/lib/types";

const REJECT_REASONS = ["Không mang thẻ, không mở được VssID", "Thẻ hết hạn", "Thông tin trên thẻ không khớp người khám", "Lý do khác"];

/** Quầy tiếp nhận nhìn thẻ thật (hoặc VssID) rồi ghi kết quả. Chỉ thẻ đã đối chiếu mới được giảm trừ khi lập hóa đơn. */
export function InsuranceCheckDialog({
  appointment,
  onClose,
  onSaved,
  onNotice,
  invalidate,
}: {
  appointment: Appointment;
  onClose: () => void;
  onSaved: (updated: Appointment) => void;
  onNotice: (message: string) => void;
  invalidate: () => Promise<void>;
}) {
  const visitDay = appointment.appointmentDate.slice(0, 10);
  const [accepted, setAccepted] = useState(true);
  const [code, setCode] = useState(appointment.healthInsuranceCode || "");
  const [validUntil, setValidUntil] = useState(toVietnamDateTimeInput(appointment.insuranceValidUntil).slice(0, 10));
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [otherReason, setOtherReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const validate = () => {
    if (!accepted) return reason === "Lý do khác" && otherReason.trim().length < 3 ? "Nhập lý do không áp dụng." : "";
    if (!code.trim()) return "Nhập mã trên thẻ.";
    if (insuranceCodeError(code)) return insuranceCodeError(code);
    if (!validUntil) return "Nhập hạn ghi trên thẻ.";
    return validUntil < visitDay ? "Thẻ hết hạn trước ngày khám. Hãy chọn Không áp dụng." : "";
  };

  const save = async () => {
    const invalid = validate();
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const updated = await apiRequest<Appointment>(`/dashboard/appointments/${appointment.id}/insurance-check`, {
        method: "PATCH",
        body: accepted ? { accepted, healthInsuranceCode: code, validUntil } : { accepted, rejectReason: reason === "Lý do khác" ? otherReason.trim() : reason },
      });
      onSaved(updated);
      onNotice(accepted ? "Đã đối chiếu thẻ BHYT" : "Đã ghi thẻ BHYT không áp dụng");
      onClose();
      await invalidate();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Chưa ghi được kết quả đối chiếu");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DsEditDialog size="md" title="Đối chiếu thẻ BHYT" onClose={onClose}>
      <p className="ds-hint" style={{ marginTop: 0 }}>Xem thẻ hoặc VssID của người khám rồi so với thông tin dưới đây.</p>
      {problem ? <DsNotice tone="bad">{problem}</DsNotice> : null}
      <DsKeyValue
        items={[
          { label: "Người khám", value: appointment.patientName },
          { label: "Ngày sinh", value: formatVietnamDate(appointment.patientDateOfBirth) || "Chưa khai" },
          { label: "Nơi đăng ký khám", value: appointment.registeredHospital || "Chưa khai" },
          { label: "Ngày khám", value: formatVietnamDate(appointment.appointmentDate) },
        ]}
      />
      <div role="radiogroup" aria-label="Kết quả đối chiếu" style={{ display: "grid", gap: 8, margin: "12px 0" }}>
        {appointment.hasBHYT ? (
          <>
            <label className="ds-check"><input type="radio" name="insurance-result" checked={accepted} onChange={() => setAccepted(true)} /><span>Thẻ đúng và còn hạn, được áp dụng</span></label>
            <label className="ds-check"><input type="radio" name="insurance-result" checked={!accepted} onChange={() => setAccepted(false)} /><span>Không áp dụng</span></label>
          </>
        ) : null}
      </div>
      {accepted ? (
        <div className="ds-grid-fields">
          <DsField label="Mã trên thẻ" htmlFor="ic-code" required>
            <DsInput id="ic-code" value={code} placeholder="Ví dụ: DN4010123456789" autoComplete="off" onChange={(event) => setCode(event.target.value)} />
          </DsField>
          <DsField label="Hạn thẻ đến ngày" htmlFor="ic-until" required>
            <VietnamDateInput id="ic-until" className="ds-input" value={validUntil} onChange={setValidUntil} />
          </DsField>
        </div>
      ) : (
        <div className="ds-grid-fields">
          <DsField label="Lý do" htmlFor="ic-reason" hint="Người khám đọc được lý do này.">
            <DsSelect id="ic-reason" value={reason} onChange={(event) => setReason(event.target.value)}>
              {REJECT_REASONS.map((item) => <option key={item}>{item}</option>)}
            </DsSelect>
          </DsField>
          {reason === "Lý do khác" ? (
            <DsField label="Ghi rõ lý do" htmlFor="ic-other" required>
              <DsInput id="ic-other" maxLength={200} value={otherReason} onChange={(event) => setOtherReason(event.target.value)} />
            </DsField>
          ) : null}
        </div>
      )}
      <div className="ds-form-actions" style={{ marginTop: 16 }}>
        <DsButton onClick={onClose}>Đóng</DsButton>
        <DsButton variant="primary" loading={busy} onClick={() => void save()}>{accepted ? "Xác nhận thẻ" : "Ghi không áp dụng"}</DsButton>
      </div>
    </DsEditDialog>
  );
}
