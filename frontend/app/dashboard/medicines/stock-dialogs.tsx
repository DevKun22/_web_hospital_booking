"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsEditDialog, DsField, DsInput, useToast } from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { apiRequest } from "@/lib/api";
import { medicineLabel, type Medicine } from "./medicine-model";

// Mỗi việc của kho một hộp riêng: nhập kho, điều chỉnh tồn, sửa giá, thêm thuốc.

/** Ghi một thay đổi của kho: báo kết quả và đóng hộp ngay, dữ liệu kho tải lại phía sau. */
export function useStockAction<T>(notice: string, run: (input: T) => Promise<unknown>, onDone: () => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      toast.success(notice);
      void queryClient.invalidateQueries({ queryKey: ["dashboard", "pharmacy"] });
      onDone();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Không lưu được thay đổi kho"),
  });
}

type DialogProps = { medicine: Medicine; onClose: () => void };

function StockForm({ title, submitLabel, busy, block, onClose, onSubmit, children }: { title: string; submitLabel: string; busy: boolean; block: string; onClose: () => void; onSubmit: () => void; children: React.ReactNode }) {
  return (
    <DsEditDialog size="md" title={title} onClose={onClose}>
      <form
        aria-label={title}
        style={{ display: "grid", gap: 12 }}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!block && !busy) onSubmit();
        }}
      >
        {children}
        {block ? <p className="ds-hint" style={{ margin: 0 }}>{block}.</p> : null}
        <div className="ds-form-actions">
          <DsButton onClick={onClose}>Đóng</DsButton>
          <DsButton type="submit" variant="primary" loading={busy} disabled={Boolean(block)}>
            {submitLabel}
          </DsButton>
        </div>
      </form>
    </DsEditDialog>
  );
}

const isWhole = (value: string) => value.trim() !== "" && Number.isInteger(Number(value));

export function ReceiveDialog({ medicine, onClose }: DialogProps) {
  const [quantity, setQuantity] = useState("");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const receive = useStockAction(
    "Đã nhập kho",
    () =>
      apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}/receipts`, {
        method: "POST",
        body: { quantity: Number(quantity), reason: "Nhập kho", batchNumber: batch.trim() || null, expiryDate: expiry || null },
      }),
    onClose,
  );
  const block = !isWhole(quantity) || Number(quantity) <= 0 ? "Nhập số lượng lớn hơn 0" : Boolean(batch.trim()) !== Boolean(expiry) ? "Cần khai cả số lô và hạn dùng, hoặc bỏ trống cả hai" : "";
  return (
    <StockForm title={`Nhập kho ${medicineLabel(medicine)}`} submitLabel="Nhập kho" busy={receive.isPending} block={block} onClose={onClose} onSubmit={() => receive.mutate(undefined)}>
      <DsField label={`Số lượng (${medicine.unit})`} htmlFor="receipt-qty" required>
        <DsInput id="receipt-qty" type="number" min={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </DsField>
      <div className="ds-grid-fields">
        <DsField label="Số lô" htmlFor="receipt-batch">
          <DsInput id="receipt-batch" value={batch} onChange={(event) => setBatch(event.target.value)} />
        </DsField>
        <DsField label="Hạn dùng" htmlFor="receipt-expiry">
          <VietnamDateInput value={expiry} onChange={setExpiry} ariaLabel="Hạn dùng" className="ds-input" />
        </DsField>
      </div>
    </StockForm>
  );
}

export function AdjustDialog({ medicine, onClose }: DialogProps) {
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const adjust = useStockAction(
    "Đã điều chỉnh tồn kho",
    () => apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}/adjustments`, { method: "POST", body: { delta: Number(delta), reason } }),
    onClose,
  );
  const block = !isWhole(delta) || Number(delta) === 0 ? "Nhập số lượng khác 0: số âm để trừ, số dương để cộng" : !reason.trim() ? "Cần ghi lý do điều chỉnh" : "";
  return (
    <StockForm title={`Điều chỉnh tồn ${medicineLabel(medicine)}`} submitLabel="Điều chỉnh" busy={adjust.isPending} block={block} onClose={onClose} onSubmit={() => adjust.mutate(undefined)}>
      <div className="ds-grid-fields">
        <DsField label={`Thay đổi (${medicine.unit})`} htmlFor="adjust-delta" required>
          <DsInput id="adjust-delta" type="number" value={delta} onChange={(event) => setDelta(event.target.value)} />
        </DsField>
        <DsField label="Lý do" htmlFor="adjust-reason" required>
          <DsInput id="adjust-reason" value={reason} onChange={(event) => setReason(event.target.value)} />
        </DsField>
      </div>
    </StockForm>
  );
}

export function PriceDialog({ medicine, onClose }: DialogProps) {
  const [price, setPrice] = useState(String(medicine.unitPrice));
  const save = useStockAction("Đã lưu giá thuốc", () => apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}`, { method: "PATCH", body: { unitPrice: Number(price) } }), onClose);
  const block = !isWhole(price) || Number(price) < 0 ? "Nhập giá là số nguyên từ 0 trở lên" : "";
  return (
    <StockForm title={`Giá bán ${medicineLabel(medicine)}`} submitLabel="Lưu giá" busy={save.isPending} block={block} onClose={onClose} onSubmit={() => save.mutate(undefined)}>
      <DsField label={`Đơn giá (VND / ${medicine.unit})`} htmlFor="med-price" hint="Giá 0 nghĩa là không tính tiền thuốc này.">
        <DsInput id="med-price" type="number" min={0} value={price} onChange={(event) => setPrice(event.target.value)} />
      </DsField>
    </StockForm>
  );
}

const emptyForm = { code: "", name: "", unit: "viên", strength: "", dosageForm: "", activeIngredient: "", minStock: "0", unitPrice: "0" };
const formFields = [
  ["code", "Mã thuốc", true],
  ["name", "Tên thuốc", true],
  ["unit", "Đơn vị", true],
  ["strength", "Hàm lượng", false],
  ["dosageForm", "Dạng bào chế", false],
  ["activeIngredient", "Hoạt chất", false],
  ["minStock", "Mức tồn tối thiểu", false],
  ["unitPrice", "Đơn giá bán (VND)", false],
] as const;

export function CreateMedicineDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(emptyForm);
  const create = useStockAction(
    "Đã thêm thuốc",
    () =>
      apiRequest("/dashboard/pharmacy/medicines", {
        method: "POST",
        body: {
          ...form,
          strength: form.strength || null,
          dosageForm: form.dosageForm || null,
          activeIngredient: form.activeIngredient || null,
          minStock: Number(form.minStock) || 0,
          unitPrice: Number(form.unitPrice) || 0,
        },
      }),
    onClose,
  );
  const block = form.code.trim() && form.name.trim() && form.unit.trim() ? "" : "Cần mã, tên và đơn vị của thuốc";
  return (
    <StockForm title="Thêm thuốc vào danh mục" submitLabel="Thêm thuốc" busy={create.isPending} block={block} onClose={onClose} onSubmit={() => create.mutate(undefined)}>
      <div className="ds-grid-fields">
        {formFields.map(([key, label, required]) => (
          <DsField key={key} label={label} htmlFor={`med-${key}`} required={required}>
            <DsInput id={`med-${key}`} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />
          </DsField>
        ))}
      </div>
    </StockForm>
  );
}
