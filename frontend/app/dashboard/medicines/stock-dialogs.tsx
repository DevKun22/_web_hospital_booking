"use client";

import { FormEvent, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { DsButton, DsDialog, DsEditDialog, DsField, DsInput, DsLoading, DsNotice, DsSelect, useToast } from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { apiRequest } from "@/lib/api";
import { getVietnamDateInput } from "@/lib/date";
import { countCheck, countOptions, isWhole, receiptCheck } from "@/lib/stock-entry";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { medicineLabel, type BatchList, type Medicine } from "./medicine-model";

// Mỗi việc của kho một hộp riêng: nhập thuốc, kiểm kê, sửa giá, tạo thuốc.

/** Ghi một thay đổi của kho: báo kết quả ngay, dữ liệu kho tải lại phía sau. */
export function useStockAction<Input = void, Result = unknown>(notice: string | ((input: Input) => string), run: (input: Input) => Promise<Result>, onDone: (result: Result, input: Input) => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: (result, input) => {
      toast.success(typeof notice === "string" ? notice : notice(input));
      void queryClient.invalidateQueries({ queryKey: ["dashboard", "pharmacy"] });
      onDone(result, input);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Không lưu được thay đổi kho"),
  });
}

type DialogProps = { medicine: Medicine; onClose: () => void };

function StockForm({ title, submitLabel, busy, block, onClose, onSubmit, extraAction, children }: { title: string; submitLabel: string; busy: boolean; block: string; onClose: () => void; onSubmit: () => void; extraAction?: React.ReactNode; children: React.ReactNode }) {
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
          {extraAction}
          <DsButton type="submit" variant="primary" loading={busy} disabled={Boolean(block)}>
            {submitLabel}
          </DsButton>
        </div>
      </form>
    </DsEditDialog>
  );
}

/** Chọn thuốc cần nhập; chưa có trong danh mục thì tạo mới rồi nhập tiếp luôn. */
function MedicineSearch({ onPick, onCreate, onClose }: { onPick: (medicine: Medicine) => void; onCreate?: (name: string) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const found = useQuery({
    queryKey: ["dashboard", "pharmacy", "medicine-search", q],
    queryFn: () => apiRequest<{ items: Medicine[] }>("/dashboard/pharmacy/medicines", { query: { q: q || undefined, isActive: "true", limit: 8 } }),
    placeholderData: keepPreviousData,
  });
  const items = found.data?.items ?? [];
  return (
    <DsDialog open size="md" title="Nhập thuốc" onOpenChange={(open) => (open ? undefined : onClose())}>
      <div style={{ display: "grid", gap: 12 }}>
        <DsField label="Tìm thuốc cần nhập" htmlFor="receipt-search">
          <DsInput id="receipt-search" autoFocus autoComplete="off" value={search} placeholder="Tên, mã hoặc hoạt chất" onChange={(event) => setSearch(event.target.value)} />
        </DsField>
        {found.error ? <DsNotice tone="bad">{found.error instanceof Error ? found.error.message : "Không tìm được thuốc"}</DsNotice> : null}
        {found.isLoading ? <DsLoading /> : null}
        <div role="group" aria-label="Thuốc tìm thấy" style={{ display: "grid", gap: 6 }}>
          {items.map((item) => (
            <DsButton key={item.id} style={{ justifyContent: "space-between", width: "100%", height: "auto", minHeight: 44, whiteSpace: "normal", textAlign: "left" }} onClick={() => onPick(item)}>
              <span>{medicineLabel(item)}</span>
              <span style={{ color: "var(--ds-muted)", fontWeight: 400, whiteSpace: "nowrap" }}>
                còn {item.stockQuantity} {item.unit}
              </span>
            </DsButton>
          ))}
        </div>
        {found.data && !items.length ? <p className="ds-hint" style={{ margin: 0 }}>Không có thuốc nào khớp.</p> : null}
        {onCreate ? (
          <DsButton variant="ghost" onClick={() => onCreate(search.trim())}>
            <Plus aria-hidden="true" />
            {search.trim() ? `Tạo thuốc mới "${search.trim()}"` : "Tạo thuốc mới"}
          </DsButton>
        ) : null}
      </div>
    </DsDialog>
  );
}

/**
 * Nhập thuốc: chưa chọn thuốc thì tìm hoặc tạo mới trước, rồi khai số lượng và lô.
 * Có `onNext` thì cho nhập liền thuốc kế tiếp mà không phải mở lại hộp.
 */
export function ReceiveDialog({ medicine, canCreate = false, onNext, onClose }: { medicine?: Medicine; canCreate?: boolean; onNext?: () => void; onClose: () => void }) {
  const [picked, setPicked] = useState<Medicine | null>(medicine ?? null);
  const [creating, setCreating] = useState<string | null>(null);
  if (picked) return <ReceiptForm medicine={picked} onNext={onNext} onClose={onClose} />;
  if (creating !== null) return <CreateMedicineDialog initialName={creating} submitLabel="Tạo và nhập tiếp" onCreated={setPicked} onClose={() => setCreating(null)} />;
  return <MedicineSearch onPick={setPicked} onCreate={canCreate ? setCreating : undefined} onClose={onClose} />;
}

function ReceiptForm({ medicine, onNext, onClose }: DialogProps & { onNext?: () => void }) {
  const [quantity, setQuantity] = useState("");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const batches = useBatches(medicine.id);
  const receive = useStockAction<boolean>(
    () => `Đã nhập ${Number(quantity)} ${medicine.unit} ${medicineLabel(medicine)}`,
    () =>
      apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}/receipts`, {
        method: "POST",
        body: { quantity: Number(quantity), reason: "Nhập kho", batchNumber: batch.trim() || null, expiryDate: expiry || null },
      }),
    (_result, next) => (next && onNext ? onNext() : onClose()),
  );
  const { block, warning, after } = receiptCheck({ quantity, batch, expiry, stock: medicine.stockQuantity, today: getVietnamDateInput() });
  // Lô đã có trong kho thì hạn dùng phải giống lần nhập trước, nên điền sẵn.
  const reuseExpiry = () => {
    const known = batches.data?.items.find((item) => item.batchNumber === batch.trim());
    if (known && !expiry) setExpiry(known.expiryDate);
  };
  return (
    <StockForm
      title={`Nhập thuốc ${medicineLabel(medicine)}`}
      submitLabel="Nhập kho"
      busy={receive.isPending}
      block={block}
      onClose={onClose}
      onSubmit={() => receive.mutate(false)}
      extraAction={
        onNext ? (
          <DsButton disabled={Boolean(block) || receive.isPending} onClick={() => receive.mutate(true)}>
            Nhập và sang thuốc khác
          </DsButton>
        ) : null
      }
    >
      <DsField label={`Số lượng nhập (${medicine.unit})`} htmlFor="receipt-qty" required>
        <DsInput id="receipt-qty" type="number" inputMode="numeric" min={1} autoFocus value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </DsField>
      <div className="ds-grid-fields">
        <DsField label="Số lô" htmlFor="receipt-batch">
          <DsInput id="receipt-batch" autoComplete="off" value={batch} onChange={(event) => setBatch(event.target.value)} onBlur={reuseExpiry} />
        </DsField>
        <DsField label="Hạn dùng" htmlFor="receipt-expiry">
          <VietnamDateInput value={expiry} onChange={setExpiry} ariaLabel="Hạn dùng" className="ds-input" />
        </DsField>
      </div>
      <p className="ds-hint" style={{ margin: 0 }}>Số lô và hạn dùng in trên vỏ hộp. Có khai thì hệ thống lấy lô gần hết hạn trước khi cấp.</p>
      {warning ? <DsNotice tone="warn">{warning}</DsNotice> : null}
      <p style={{ margin: 0 }}>
        Trong kho đang có <strong>{medicine.stockQuantity}</strong> {medicine.unit}
        {after === null ? "." : <>, sau khi nhập là <strong>{after}</strong> {medicine.unit}.</>}
      </p>
    </StockForm>
  );
}

const useBatches = (medicineId: string) =>
  useQuery({ queryKey: ["dashboard", "pharmacy", "batches", medicineId], queryFn: () => apiRequest<BatchList>(`/dashboard/pharmacy/medicines/${medicineId}/batches`) });

const countReasons = ["Kiểm kê", "Hư hỏng, vỡ", "Thất lạc", "Nhập nhầm"];

/** Kiểm kê: gõ số đếm được của một lô, hệ thống tự tính phần chênh và ghi vào sổ kho. */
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
    "Đã lưu kết quả kiểm kê",
    () =>
      apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}/adjustments`, {
        method: "POST",
        body: { delta, reason: note.trim() ? `${reason}: ${note.trim()}` : reason, batchId: current?.id || null },
      }),
    onClose,
  );
  return (
    <StockForm title={`Kiểm kê ${medicineLabel(medicine)}`} submitLabel="Lưu kiểm kê" busy={save.isPending} block={block} onClose={onClose} onSubmit={() => save.mutate()}>
      {batches.error ? <DsNotice tone="bad">{batches.error instanceof Error ? batches.error.message : "Không tải được lô thuốc"}</DsNotice> : null}
      {batches.isLoading ? <DsLoading /> : null}
      {current ? (
        <>
          <DsField label="Lô đang đếm" htmlFor="count-lot">
            <DsSelect id="count-lot" value={current.id} onChange={(event) => { setLot(event.target.value); setCounted(""); }}>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </DsSelect>
          </DsField>
          <DsField label={`Số đếm được (${medicine.unit})`} htmlFor="count-qty" hint={`Hệ thống đang ghi ${current.quantity} ${medicine.unit}.`} required>
            <DsInput id="count-qty" type="number" inputMode="numeric" min={0} autoFocus value={counted} onChange={(event) => setCounted(event.target.value)} />
          </DsField>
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
            <DsField label="Ghi chú" htmlFor="count-note">
              <DsInput id="count-note" maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
            </DsField>
          </div>
        </>
      ) : null}
    </StockForm>
  );
}

export function PriceDialog({ medicine, onClose }: DialogProps) {
  const [price, setPrice] = useState(String(medicine.unitPrice));
  const save = useStockAction("Đã lưu giá thuốc", () => apiRequest(`/dashboard/pharmacy/medicines/${medicine.id}`, { method: "PATCH", body: { unitPrice: Number(price) } }), onClose);
  const block = !isWhole(price) || Number(price) < 0 ? "Nhập giá là số nguyên từ 0 trở lên" : "";
  return (
    <StockForm title={`Giá bán ${medicineLabel(medicine)}`} submitLabel="Lưu giá" busy={save.isPending} block={block} onClose={onClose} onSubmit={() => save.mutate()}>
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

export function CreateMedicineDialog({ initialName = "", submitLabel = "Tạo thuốc", onCreated, onClose }: { initialName?: string; submitLabel?: string; onCreated?: (medicine: Medicine) => void; onClose: () => void }) {
  const [form, setForm] = useState({ ...emptyForm, name: initialName });
  const create = useStockAction(
    "Đã tạo thuốc",
    () =>
      apiRequest<Medicine>("/dashboard/pharmacy/medicines", {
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
    (medicine) => (onCreated ? onCreated(medicine) : onClose()),
  );
  const block = form.code.trim() && form.name.trim() && form.unit.trim() ? "" : "Cần mã, tên và đơn vị của thuốc";
  return (
    <StockForm title="Tạo thuốc mới" submitLabel={submitLabel} busy={create.isPending} block={block} onClose={onClose} onSubmit={() => create.mutate()}>
      <div className="ds-grid-fields">
        {formFields.map(([key, label, required]) => (
          <DsField key={key} label={label} htmlFor={`med-${key}`} required={required}>
            <DsInput id={`med-${key}`} list={key === "unit" ? "med-units" : undefined} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} />
          </DsField>
        ))}
      </div>
      <datalist id="med-units">
        {["viên", "gói", "ống", "chai", "lọ", "tuýp"].map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
    </StockForm>
  );
}
