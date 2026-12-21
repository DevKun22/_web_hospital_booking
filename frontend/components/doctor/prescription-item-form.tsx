"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import { DsButton, DsField, DsInput, DsTextarea } from "@/components/ds";
import { MedicinePicker, medicineDisplayName } from "@/components/dashboard/medicine-picker";
import {
  CUSTOM_FREQUENCY,
  DAY_SUGGESTIONS,
  DOSE_SUGGESTIONS,
  FREQUENCY_PRESETS,
  type DosingForm,
  autoQuantity,
  buildDosagePayload,
  buildDurationPayload,
  buildFrequencyPayload,
  buildPreview,
  emptyDosing,
  formatNumber,
  parseDosing,
  parseNumber,
  validateDosing,
} from "@/lib/prescription-dosing";
import type { PrescriptionItem } from "@/lib/types";

// Biểu mẫu thêm/sửa một dòng thuốc: gợi ý nhanh cách dùng, tự tính số lượng, câu hướng dẫn xem trước và lỗi ngay tại ô.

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
  unit: form.dosing.unit.trim() || null,
  instruction: form.instruction.trim() || null,
  // Dòng không gắn thuốc kho luôn là mua ngoài (máy chủ tự xác định).
  buyOutside: Boolean(form.medicineId) && form.buyOutside,
  sortOrder,
});


export const isItemFormValid = (form: ItemForm) => {
  const problems = validateDosing(form.dosing, { quantity: form.quantity, buyOutside: form.buyOutside || !form.medicineId });
  return !(problems.dose || problems.days || problems.frequency || problems.quantity);
};

export function PrescriptionItemForm({
  form: itemForm,
  setForm: setItemForm,
  attempted,
  editing,
  busy,
  onSubmit,
  onCancel,
}: {
  form: ItemForm;
  setForm: Dispatch<SetStateAction<ItemForm>>;
  attempted: boolean;
  editing: boolean;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  const setField = <K extends keyof ItemForm>(field: K, value: ItemForm[K]) => setItemForm((current) => ({ ...current, [field]: value }));
  // Đổi cách dùng thì số lượng tự tính lại, trừ khi bác sĩ đã tự sửa số lượng.
  const setDosing = (patch: Partial<DosingForm>) =>
    setItemForm((current) => {
      const dosing = { ...current.dosing, ...patch };
      const auto = autoQuantity(dosing);
      return { ...current, dosing, quantity: current.quantityManual || auto === null ? current.quantity : String(auto) };
    });
  const usesStock = Boolean(itemForm.medicineId) && !itemForm.buyOutside;
  const errors = validateDosing(itemForm.dosing, { quantity: itemForm.quantity, buyOutside: !usesStock });
  const shown = (message?: string) => (attempted ? message : undefined);
  const autoQty = autoQuantity(itemForm.dosing);
  const unitLabel = itemForm.dosing.unit.trim();

  return (
              <form className="ds-card__body" onSubmit={onSubmit} style={{ borderTop: "1px solid var(--ds-line)" }} aria-label={editing ? "Sửa thuốc" : "Thêm thuốc"}>
                <MedicinePicker
                  onPick={(option) =>
                    setItemForm((current) => ({ ...current, medicineId: option.id, medicineName: medicineDisplayName(option), dosing: { ...current.dosing, unit: option.unit || current.dosing.unit } }))
                  }
                />
                <DsField
                  label="Tên thuốc"
                  htmlFor="item-name"
                  required
                  hint={itemForm.medicineId ? "Đã chọn từ danh mục kho. Sửa tên tay thì thuốc trở thành thuốc người khám tự mua." : "Thuốc ngoài danh mục: người khám tự mua."}
                >
                  <DsInput
                    id="item-name"
                    value={itemForm.medicineName}
                    required
                    onChange={(event) => setItemForm((current) => ({ ...current, medicineId: null, medicineName: event.target.value }))}
                  />
                </DsField>
                <div className="ds-grid-fields">
                  <DsField label="Mỗi lần dùng" htmlFor="item-dose" hint="Ví dụ: 1, 2, 0,5." error={shown(errors.dose)}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <DsInput id="item-dose" inputMode="decimal" value={itemForm.dosing.dose} onChange={(event) => setDosing({ dose: event.target.value.replace(/[^\d.,]/g, "") })} style={{ width: 90 }} />
                      <DsInput aria-label="Đơn vị" id="item-unit" value={itemForm.dosing.unit} placeholder="viên" onChange={(event) => setDosing({ unit: event.target.value })} style={{ width: 110 }} />
                    </div>
                    <div className="ds-chips">
                      {DOSE_SUGGESTIONS.map((value) => (
                        <button key={value} type="button" className="ds-chip" aria-pressed={itemForm.dosing.dose === value} onClick={() => setDosing({ dose: value })}>
                          {value}
                          {unitLabel ? ` ${unitLabel}` : ""}
                        </button>
                      ))}
                    </div>
                  </DsField>
                  <DsField label="Dùng trong bao lâu" htmlFor="item-days" hint="Ví dụ: 5 ngày, 7 ngày." error={shown(errors.days)}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <DsInput id="item-days" inputMode="numeric" value={itemForm.dosing.days} onChange={(event) => setDosing({ days: event.target.value.replace(/\D/g, "") })} style={{ width: 90 }} />
                      <span>ngày</span>
                    </div>
                    <div className="ds-chips">
                      {DAY_SUGGESTIONS.map((value) => (
                        <button key={value} type="button" className="ds-chip" aria-pressed={itemForm.dosing.days === value} onClick={() => setDosing({ days: value })}>
                          {value} ngày
                        </button>
                      ))}
                    </div>
                  </DsField>
                </div>
                <DsField label="Dùng mấy lần" error={shown(errors.frequency)}>
                  <div className="ds-chips" role="group" aria-label="Tần suất">
                    {FREQUENCY_PRESETS.map((preset) => (
                      <button key={preset.id} type="button" className="ds-chip" aria-pressed={itemForm.dosing.freqId === preset.id} onClick={() => setDosing({ freqId: preset.id })}>
                        {preset.label}
                      </button>
                    ))}
                    <button type="button" className="ds-chip" aria-pressed={itemForm.dosing.freqId === CUSTOM_FREQUENCY} onClick={() => setDosing({ freqId: CUSTOM_FREQUENCY })}>
                      Ghi tay
                    </button>
                  </div>
                  {itemForm.dosing.freqId === CUSTOM_FREQUENCY ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
                      <DsInput aria-label="Cách dùng ghi tay" placeholder="Ví dụ: sáng 1 viên, tối 2 viên" value={itemForm.dosing.customFreq} onChange={(event) => setDosing({ customFreq: event.target.value })} style={{ flex: 1, minWidth: 180 }} />
                      <span>tổng</span>
                      <DsInput aria-label="Tổng số lượng dùng mỗi ngày" inputMode="decimal" value={itemForm.dosing.customPerDay} onChange={(event) => setDosing({ customPerDay: event.target.value.replace(/[^\d.,]/g, "") })} style={{ width: 70 }} />
                      <span>{unitLabel || "đơn vị"}/ngày</span>
                    </div>
                  ) : null}
                </DsField>
                <DsField
                  label="Số lượng cấp"
                  htmlFor="item-quantity"
                  hint={itemForm.dosing.freqId === "prn" ? "Dùng khi cần: nhập số lượng cấp bằng tay." : undefined}
                  error={shown(errors.quantity) ?? errors.quantityWarning}
                >
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <DsInput
                      id="item-quantity"
                      inputMode="numeric"
                      value={itemForm.quantity}
                      onChange={(event) => setItemForm((current) => ({ ...current, quantity: event.target.value.replace(/\D/g, ""), quantityManual: true }))}
                      style={{ width: 100 }}
                    />
                    <span>{unitLabel}</span>
                    {autoQty !== null ? (
                      <small style={{ color: "var(--ds-muted)" }}>
                        = {formatNumber(parseNumber(itemForm.dosing.dose) || 0)} × {itemForm.dosing.freqId === CUSTOM_FREQUENCY ? "" : `${FREQUENCY_PRESETS.find((item) => item.id === itemForm.dosing.freqId)?.perDay ?? 0} lần × `}
                        {itemForm.dosing.days} ngày = {autoQty}
                      </small>
                    ) : null}
                    {itemForm.quantityManual && autoQty !== null ? (
                      <DsButton variant="ghost" onClick={() => setItemForm((current) => ({ ...current, quantity: String(autoQty), quantityManual: false }))}>
                        Tính lại tự động
                      </DsButton>
                    ) : null}
                  </div>
                </DsField>
                {itemForm.medicineId ? (
                  <label className="ds-check" style={{ cursor: "pointer" }}>
                    <input type="checkbox" checked={itemForm.buyOutside} onChange={(event) => setField("buyOutside", event.target.checked)} />
                    <span>Người khám tự mua ngoài (không trừ kho, không tính tiền)</span>
                  </label>
                ) : null}
                <div className="ds-preview" aria-live="polite">
                  <small>Người khám sẽ thấy</small>
                  <div>{buildPreview(itemForm.dosing, itemForm.instruction) || "Nhập cách dùng để xem câu hướng dẫn."}</div>
                </div>
                <DsField label="Hướng dẫn thêm (không bắt buộc)" htmlFor="item-instruction">
                  <DsTextarea id="item-instruction" rows={2} placeholder="Ví dụ: uống sau ăn" value={itemForm.instruction} onChange={(event) => setField("instruction", event.target.value)} />
                </DsField>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <DsButton onClick={onCancel}>Hủy</DsButton>
                  <DsButton type="submit" variant="primary" loading={busy}>
                    {editing ? "Lưu thuốc" : "Thêm thuốc"}
                  </DsButton>
                </div>
              </form>
  );
}
