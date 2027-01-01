import { DsButton, DsField, DsTextarea } from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { getVietnamDateInput } from "@/lib/date";
import { LIMIT } from "@/lib/person-fields";
import { addDaysToInput } from "../schedules/schedule-model";

const QUICK_DAYS = [7, 14, 30];

// Hẹn tái khám: chọn nhanh theo số ngày hoặc tự chọn ngày, kèm lời dặn người khám nhìn thấy khi kết quả được công bố.
export function FollowUpFields({
  visitDate,
  date,
  note,
  disabled,
  onChange,
}: {
  visitDate: string;
  date: string;
  note: string;
  disabled: boolean;
  onChange: (patch: { followUpDate?: string; followUpNote?: string }) => void;
}) {
  const today = getVietnamDateInput();
  const from = today > visitDate ? today : visitDate;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <DsField label="Hẹn tái khám" htmlFor="rf-follow-up" hint={date ? undefined : "Để trống nếu không cần tái khám."}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <div style={{ flex: "1 1 150px", maxWidth: 190 }}>
            <VietnamDateInput id="rf-follow-up" value={date} min={addDaysToInput(visitDate, 1)} max={addDaysToInput(visitDate, 366)} ariaLabel="Ngày hẹn tái khám" className="ds-input" disabled={disabled} onChange={(followUpDate) => onChange({ followUpDate })} />
          </div>
          {QUICK_DAYS.map((days) => {
            const value = addDaysToInput(from, days);
            return (
              <DsButton key={days} variant={date === value ? "primary" : "default"} aria-pressed={date === value} disabled={disabled} onClick={() => onChange({ followUpDate: value })}>
                {days} ngày
              </DsButton>
            );
          })}
          {date && !disabled ? <DsButton variant="ghost" onClick={() => onChange({ followUpDate: "", followUpNote: "" })}>Bỏ hẹn</DsButton> : null}
        </div>
      </DsField>
      {date ? (
        <DsField label="Lời dặn tái khám" htmlFor="rf-follow-up-note" hint="Người khám nhìn thấy khi kết quả được công bố.">
          <DsTextarea id="rf-follow-up-note" rows={2} maxLength={LIMIT.note} value={note} disabled={disabled} placeholder="Ví dụ: mang theo đơn thuốc và kết quả xét nghiệm" onChange={(event) => onChange({ followUpNote: event.target.value })} />
        </DsField>
      ) : null}
    </div>
  );
}
