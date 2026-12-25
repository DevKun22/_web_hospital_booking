"use client";

import { DsStatusPill } from "@/components/ds";
import { MedicalFileField } from "./medical-file";

// Thẻ tệp kết quả của hồ sơ: tệp đã đính kèm (hoặc tệp mới chưa lưu) và vùng chọn tệp.
export function ResultFileCard({
  recordId,
  url,
  savedUrl,
  canEdit,
  onChange,
  onBusyChange,
}: {
  recordId: string;
  url: string;
  savedUrl: string | null;
  canEdit: boolean;
  onChange: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  return (
    <div className="ds-card">
      <div className="ds-card__head">
        <h3>Tệp kết quả</h3>
        <DsStatusPill>Riêng tư</DsStatusPill>
      </div>
      <div className="ds-card__body">
        {!url && !canEdit ? <p style={{ margin: 0, color: "var(--ds-muted)" }}>Hồ sơ không có tệp kết quả.</p> : null}
        <MedicalFileField
          inputId="record-file"
          url={url}
          savedUrl={savedUrl}
          path={`/dashboard/medical-records/${recordId}/file`}
          title="Tệp kết quả"
          canEdit={canEdit}
          pendingHint="chưa lưu, bấm Lưu hồ sơ để đính kèm"
          onChange={onChange}
          onBusyChange={onBusyChange}
        />
      </div>
    </div>
  );
}
