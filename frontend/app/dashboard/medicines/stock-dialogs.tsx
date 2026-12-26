"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsEditDialog, DsField, DsInput, DsLoading, DsNotice, DsSelect, useToast } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { countCheck, countOptions, priceCheck } from "@/lib/stock-entry";
import { medicineLabel, type BatchList, type Medicine } from "./medicine-model";

// Phần dùng chung của các hộp ở kho, cùng hai hộp đếm lại kho và sửa giá, mức nhắc. Nhập thuốc nằm ở receive-dialog.

/** Ghi một thay đổi của kho: báo kết quả ngay, dữ liệu kho tải lại phía sau. */
export function useStockAction<Input = void, Result = unknown>(notice: string | null, run: (input: Input) => Promise<Result>, onDone: (result: Result, input: Input) => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: (result, input) => {
      if (notice) toast.success(notice);
      void queryClient.invalidateQueries({ queryKey: ["dashboard", "pharmacy"] });
      onDone(result, input);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Không lưu được thay đổi kho"),
  });
}

export type DialogProps = { medicine: Medicine; onClose: () => void };

export function StockForm({ title, submitLabel, busy, block, onClose, onBack, onSubmit, children }: { title: string; submitLabel: string; busy: boolean; block: string; onClose: () => void; onBack?: () => void; onSubmit: () => void; children: React.ReactNode }) {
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
          <DsButton onClick={onBack ?? onClose}>{onBack ? "Quay lại" : "Đóng"}</DsButton>
          <DsButton type="submit" variant="primary" loading={busy} disabled={Boolean(block)}>
            {submitLabel}
          </DsButton>
        </div>
      </form>
    </DsEditDialog>
  );
}

/** Ô nhập kèm ví dụ bên trong và lời giải thích luôn hiện bên dưới. */
export function HelpInput({ id, label, hint, required, ...input }: { id: string; label: string; hint: string; required?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <DsField label={label} htmlFor={id} hint={hint} required={required}>
      <DsInput id={id} autoComplete="off" aria-describedby={`${id}-hint`} {...input} />
    </DsField>
  );
}

export const useBatches = (medicineId: string) =>
  useQuery({ queryKey: ["dashboard", "pharmacy", "batches", medicineId], queryFn: () => apiRequest<BatchList>(`/dashboard/pharmacy/medicines/${medicineId}/batches`) });

const countReasons = ["Đếm lại kho", "Hư hỏng, vỡ", "Thất lạc", "Nhập nhầm"];

/** Đếm lại kho: gõ số đếm được của một lô, hệ thống tự tính phần chênh và ghi vào lịch sử. */
export function CountDialog({ medicine, onClose }: DialogProps) {
  const batches = useBatches(medicine.id);
  const [lot, setLot] = useState<string | null>(null);
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState(countReasons[0]);
  const [note, setNote] = useState("");
  const options = countOptions(batches.data);
  const current = options.find((item) => item.id === lot) ?? options[0];
  const { delta, block } = countCheck(counted, current?.quantity);
  const save = useStockAction(
    "Đã lưu số đếm được",
    () =>
      apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}/adjustments`, {
        method: "POST",
        body: { delta, reason: note.trim() ? `${reason}: ${note.trim()}` : reason, batchId: current?.id || null },
      }),
    onClose,
  );
  return (
    <StockForm title={`Đếm lại kho ${medicineLabel(medicine)}`} submitLabel="Lưu số đếm được" busy={save.isPending} block={block} onClose={onClose} onSubmit={() => save.mutate()}>
      {batches.error ? <DsNotice tone="bad">{batches.error instanceof Error ? batches.error.message : "Không tải được lô thuốc"}</DsNotice> : null}
      {batches.isLoading ? <DsLoading /> : null}
      {current ? (
        <>
          <DsField label="Lô đang đếm" htmlFor="count-lot" hint="Đếm từng lô một. Số lô in trên vỏ hộp.">
            <DsSelect id="count-lot" value={current.id} onChange={(event) => { setLot(event.target.value); setCounted(""); }}>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </DsSelect>
          </DsField>
          <HelpInput
            id="count-qty"
            label={`Số đếm được (${medicine.unit})`}
            hint={`Đếm số ${medicine.unit} thực tế trên kệ. Hệ thống đang ghi ${current.quantity} ${medicine.unit}.`}
            placeholder={`Ví dụ: ${Math.max(current.quantity - 1, 0)}`}
            required
            type="number"
            inputMode="numeric"
            min={0}
            autoFocus
            value={counted}
            onChange={(event) => setCounted(event.target.value)}
          />
          {delta ? (
            <DsNotice tone={delta < 0 ? "warn" : "info"}>
              {delta < 0 ? `Thiếu ${-delta}` : `Thừa ${delta}`} {medicine.unit} so với hệ thống. Lưu thì tồn của lô này thành {counted} {medicine.unit}.
            </DsNotice>
          ) : null}
          <div className="ds-grid-fields">
            <DsField label="Lý do" htmlFor="count-reason">
              <DsSelect id="count-reason" value={reason} onChange={(event) => setReason(event.target.value)}>
                {countReasons.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </DsSelect>
            </DsField>
            <HelpInput id="count-note" label="Ghi chú" hint="Không bắt buộc." placeholder="Ví dụ: vỡ 2 viên khi xếp kệ" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
        </>
      ) : null}
    </StockForm>
  );
}

/** Giá bán và mức nhắc sắp hết của một thuốc; không đụng tới số tồn. */
export function PriceDialog({ medicine, onClose }: DialogProps) {
  const [price, setPrice] = useState(String(medicine.unitPrice));
  const [minStock, setMinStock] = useState(String(medicine.minStock));
  const save = useStockAction(
    "Đã lưu giá bán và mức nhắc",
    () => apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}`, { method: "PATCH", body: { unitPrice: Number(price), minStock: Number(minStock) } }),
    onClose,
  );
  return (
    <StockForm title={`Giá và mức nhắc ${medicineLabel(medicine)}`} submitLabel="Lưu" busy={save.isPending} block={priceCheck(price, minStock)} onClose={onClose} onSubmit={() => save.mutate()}>
      <HelpInput id="med-price" label={`Giá bán mỗi ${medicine.unit} (đồng)`} hint="Để 0 nếu không tính tiền thuốc này." placeholder="Ví dụ: 1500" type="number" inputMode="numeric" min={0} value={price} onChange={(event) => setPrice(event.target.value)} />
      <HelpInput id="med-min" label={`Báo sắp hết khi còn (${medicine.unit})`} hint="Chỉ để nhắc nhập thêm, không chặn nhập hay cấp thuốc." placeholder="Ví dụ: 100" type="number" inputMode="numeric" min={0} value={minStock} onChange={(event) => setMinStock(event.target.value)} />
    </StockForm>
  );
}
