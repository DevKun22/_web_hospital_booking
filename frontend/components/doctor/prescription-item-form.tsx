"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { DsButton, DsInput, DsSelect, DsStatusPill } from "@/components/ds";
import { availabilityLabel, availabilityTone } from "@/components/dashboard/medicine-picker";
import {
  CUSTOM_FREQUENCY,
  FREQUENCY_PRESETS,
  type DosingForm,
  autoQuantity,
  buildDosagePayload,
  buildDurationPayload,
  buildFrequencyPayload,
  buildPreview,
  emptyDosing,
  parseDosing,
  validateDosing,
} from "@/lib/prescription-dosing";
import type { MedicineAvailability, PrescriptionItem } from "@/lib/types";

// Một dòng của bảng kê thuốc, sửa ngay tại chỗ: tự tính số lượng, câu người khám sẽ thấy và lỗi ngay dưới dòng.
// Rời khỏi dòng (hoặc Enter) thì lưu; dòng chưa đủ cách dùng nằm lại trên bảng, chưa gửi máy chủ.

export type ItemForm = {
  // Thuốc chọn từ danh mục kho; null là thuốc ngoài danh mục (gõ tay).
  medicineId: string | null;
  medicineName: string;
  // Liều mỗi lần, tần suất, số ngày và đơn vị; chuỗi gửi máy chủ được dựng từ đây (xem lib/prescription-dosing).
  dosing: DosingForm;
  quantity: string;
  // Bác sĩ đã tự sửa số lượng: không tự tính lại khi đổi liều, tần suất, số ngày.
  quantityManual: boolean;
  instruction: string;
  // Thuốc có trong kho nhưng người khám tự mua ngoài: không trừ kho, không tính tiền.
  buyOutside: boolean;
};

export const emptyItemForm: ItemForm = { medicineId: null, medicineName: "", dosing: emptyDosing, quantity: "", quantityManual: false, instruction: "", buyOutside: false };

export const toItemForm = (item: PrescriptionItem): ItemForm => {
  const dosing = parseDosing(item);
  const auto = autoQuantity(dosing);
  return {
    medicineId: item.medicineId,
    medicineName: item.medicineName,
    dosing,
    quantity: item.quantity === null ? "" : String(item.quantity),
    quantityManual: item.quantity !== null && item.quantity !== auto,
    instruction: item.instruction || "",
    buyOutside: item.fulfillmentStatus === "OUTSIDE" && Boolean(item.medicineId),
  };
};

export const buildItemPayload = (form: ItemForm, sortOrder: number) => ({
  medicineId: form.medicineId,
  medicineName: form.medicineName.trim(),
  dosage: buildDosagePayload(form.dosing),
  frequency: buildFrequencyPayload(form.dosing),
  duration: buildDurationPayload(form.dosing),
  quantity: form.quantity ? Number(form.quantity) : null,
  unit: form.dosing.stockUnit || form.dosing.unit.trim() || null,
  instruction: form.instruction.trim() || null,
  // Dòng không gắn thuốc kho luôn là mua ngoài (máy chủ tự xác định).
  buyOutside: Boolean(form.medicineId) && form.buyOutside,
  sortOrder,
});


export const isItemFormValid = (form: ItemForm) => {
  const problems = validateDosing(form.dosing, { quantity: form.quantity, buyOutside: form.buyOutside || !form.medicineId });
  return !(problems.dose || problems.days || problems.frequency || problems.quantity);
};

export function PrescriptionItemRow({
  saved,
  initial,
  availability,
  warning,
  note,
  onSave,
  onRemove,
  onPendingChange,
}: {
  /** Biểu mẫu của dòng đã lưu trên máy chủ; bỏ trống với dòng mới thêm. */
  saved?: ItemForm;
  initial: ItemForm;
  availability?: MedicineAvailability;
  warning?: string;
  note?: string;
  onSave: (form: ItemForm) => Promise<boolean>;
  onRemove: () => void;
  /** Dòng còn thay đổi chưa lên máy chủ. */
  onPendingChange: (pending: boolean) => void;
}) {
  // null: chưa sửa gì, hiện đúng dữ liệu máy chủ.
  const [draft, setDraft] = useState<ItemForm | null>(saved ? null : initial);
  const [attempted, setAttempted] = useState(false);
  const [detailOpen, setDetailOpen] = useState(Boolean(initial.instruction));
  const saving = useRef(false);
  const form = draft ?? saved ?? initial;
  const pending = !saved || (draft !== null && JSON.stringify(buildItemPayload(draft, 0)) !== JSON.stringify(buildItemPayload(saved, 0)));
  const usesStock = Boolean(form.medicineId) && !form.buyOutside;
  const errors = validateDosing(form.dosing, { quantity: form.quantity, buyOutside: !usesStock });
  const problem = attempted ? errors.dose ?? errors.frequency ?? errors.days ?? errors.quantity : undefined;

  const report = useRef(onPendingChange);
  useEffect(() => {
    report.current = onPendingChange;
  });
  useEffect(() => {
    report.current(pending);
    return () => report.current(false);
  }, [pending]);

  const change = (update: (current: ItemForm) => ItemForm) => setDraft((current) => update(current ?? saved ?? initial));
  const setField = <K extends keyof ItemForm>(field: K, value: ItemForm[K]) => change((current) => ({ ...current, [field]: value }));
  // Đổi cách dùng thì số lượng tự tính lại, trừ khi bác sĩ đã tự sửa số lượng.
  const setDosing = (patch: Partial<DosingForm>) =>
    change((current) => {
      const dosing = { ...current.dosing, ...patch };
      const auto = autoQuantity(dosing);
      return { ...current, dosing, quantity: current.quantityManual || auto === null ? current.quantity : String(auto) };
    });

  const commit = async () => {
    if (saving.current || !pending) return;
    setAttempted(true);
    if (!form.medicineName.trim() || !isItemFormValid(form)) return;
    saving.current = true;
    const sent = form;
    const ok = await onSave(sent);
    saving.current = false;
    // Đang gõ tiếp trong lúc lưu thì giữ phần mới gõ.
    if (ok) setDraft((current) => (current === sent ? null : current));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void commit();
  };
  const name = form.medicineName || "thuốc mới";

  return (
    <form
      className="ds-rx__row"
      aria-label={name}
      noValidate
      onSubmit={submit}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) void commit();
      }}
    >
      <div className="ds-rx__name">
        <strong>{form.medicineName}</strong>
        {availability ? <DsStatusPill tone={availabilityTone[availability]}>{availabilityLabel[availability]}</DsStatusPill> : null}
        {!form.medicineId ? <DsStatusPill tone="neutral">Ngoài danh mục</DsStatusPill> : null}
      </div>
      <label className="ds-rx__cell">
        <span>Mỗi lần</span>
        <span className="ds-rx__pair">
          <DsInput autoFocus={!saved} aria-label={`Mỗi lần dùng, ${name}`} inputMode="decimal" value={form.dosing.dose} placeholder={form.dosing.doseRaw} onChange={(event) => setDosing({ dose: event.target.value.replace(/[^\d.,]/g, "") })} />
          <DsInput aria-label={`Đơn vị liều, ${name}`} maxLength={30} value={form.dosing.unit} placeholder="viên" onChange={(event) => setDosing({ unit: event.target.value })} />
        </span>
      </label>
      <label className="ds-rx__cell">
        <span>Số lần</span>
        <DsSelect aria-label={`Số lần dùng, ${name}`} value={form.dosing.freqId} onChange={(event) => setDosing({ freqId: event.target.value })}>
          <option value="">Chọn</option>
          {FREQUENCY_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
          <option value={CUSTOM_FREQUENCY}>Ghi tay</option>
        </DsSelect>
      </label>
      <label className="ds-rx__cell">
        <span>Số ngày</span>
        <DsInput aria-label={`Số ngày, ${name}`} inputMode="numeric" value={form.dosing.days} placeholder={form.dosing.daysRaw} onChange={(event) => setDosing({ days: event.target.value.replace(/\D/g, "") })} />
      </label>
      <label className="ds-rx__cell">
        <span>SL cấp{form.dosing.stockUnit ? ` (${form.dosing.stockUnit})` : ""}</span>
        <DsInput aria-label={`Số lượng cấp, ${name}`} inputMode="numeric" value={form.quantity} onChange={(event) => change((current) => ({ ...current, quantity: event.target.value.replace(/\D/g, ""), quantityManual: true }))} />
      </label>
      <DsButton variant="ghost" icon className="ds-rx__remove" aria-label={`Xóa ${name}`} onClick={onRemove}>
        <Trash2 />
      </DsButton>
      <button type="submit" hidden />

      {form.dosing.freqId === CUSTOM_FREQUENCY ? (
        <div className="ds-rx__extra">
          <DsInput aria-label={`Cách dùng ghi tay, ${name}`} maxLength={200} placeholder="Ví dụ: sáng 1 viên, tối 2 viên" value={form.dosing.customFreq} onChange={(event) => setDosing({ customFreq: event.target.value })} />
          <DsInput aria-label={`Tổng số lượng dùng mỗi ngày, ${name}`} inputMode="decimal" placeholder="Tổng/ngày" value={form.dosing.customPerDay} onChange={(event) => setDosing({ customPerDay: event.target.value.replace(/[^\d.,]/g, "") })} style={{ flex: "0 0 110px" }} />
        </div>
      ) : null}
      <div className="ds-rx__foot">
        <span className="ds-rx__preview">{buildPreview(form.dosing, form.instruction)}</span>
        {form.medicineId ? (
          <label className="ds-check">
            <input type="checkbox" checked={form.buyOutside} onChange={(event) => setField("buyOutside", event.target.checked)} />
            <span>Mua ngoài</span>
          </label>
        ) : null}
        {!detailOpen ? (
          <button type="button" className="ds-rx__link" onClick={() => setDetailOpen(true)}>
            + Hướng dẫn thêm
          </button>
        ) : null}
      </div>
      {detailOpen ? (
        <div className="ds-rx__extra">
          <DsInput aria-label={`Hướng dẫn thêm, ${name}`} maxLength={500} placeholder="Ví dụ: uống sau ăn" value={form.instruction} onChange={(event) => setField("instruction", event.target.value)} />
        </div>
      ) : null}
      {problem ? <small className="ds-rx__error" role="alert">{problem}</small> : null}
      {!problem && errors.quantityWarning ? <small className="ds-rx__warn">{errors.quantityWarning}</small> : null}
      {warning ? <small className="ds-rx__warn">{warning}</small> : null}
      {note ? <small className="ds-rx__warn">{note}</small> : null}
    </form>
  );
}
