"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { DsButton, DsDialog, DsField, DsLoading, DsNotice } from "@/components/ds";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { apiRequest } from "@/lib/api";
import { getVietnamDateInput } from "@/lib/date";
import { isLow, priceCheck, receiptCheck, stockNote } from "@/lib/stock-entry";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { isoToDate, medicineLabel, type Medicine } from "./medicine-model";
import { HelpInput, StockForm, useBatches, useStockAction, type DialogProps } from "./stock-dialogs";

// Nhập thuốc theo ba bước: chọn thuốc (hoặc tạo mới), khai lô hàng, xem kết quả.

type Receipt = { quantity: number; batch: string; expiry: string; left: number };

const steps = ["Chọn thuốc", "Khai lô hàng", "Xong"];

function ReceiveSteps({ current }: { current: number }) {
  return (
    <ol className="ds-wizard" aria-label="Các bước nhập thuốc">
      {steps.map((label, index) => (
        <li key={label} aria-current={index === current ? "step" : undefined} className={index < current ? "is-done" : undefined}>
          {index + 1}. {label}
        </li>
      ))}
    </ol>
  );
}

export function ReceiveDialog({ medicine, canCreate = false, onClose }: { medicine?: Medicine; canCreate?: boolean; onClose: () => void }) {
  const [picked, setPicked] = useState<Medicine | null>(medicine ?? null);
  const [creating, setCreating] = useState<string | null>(null);
  const [done, setDone] = useState<Receipt | null>(null);
  const restart = () => {
    setPicked(null);
    setCreating(null);
    setDone(null);
  };
  if (picked && done) return <ReceiptDone medicine={picked} receipt={done} onNext={restart} onClose={onClose} />;
  if (picked) return <ReceiptForm medicine={picked} onDone={setDone} onBack={medicine ? undefined : restart} onClose={onClose} />;
  if (creating !== null) return <CreateMedicineDialog receiving initialName={creating} onCreated={setPicked} onBack={() => setCreating(null)} onClose={onClose} />;
  return <MedicineSearch onPick={setPicked} onCreate={canCreate ? setCreating : undefined} onClose={onClose} />;
}

/** Bước 1: tìm thuốc đã có trong kho; chưa có thì tạo mới rồi nhập tiếp luôn. */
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
        <ReceiveSteps current={0} />
        <HelpInput id="receipt-search" label="Thuốc cần nhập" hint="Gõ tên, mã hoặc hoạt chất, rồi bấm chọn thuốc ở dưới." placeholder="Ví dụ: Paracetamol hoặc PARA500" autoFocus value={search} onChange={(event) => setSearch(event.target.value)} />
        {found.error ? <DsNotice tone="bad">{found.error instanceof Error ? found.error.message : "Không tìm được thuốc"}</DsNotice> : null}
        {found.isLoading ? <DsLoading /> : null}
        <div role="group" aria-label="Thuốc tìm thấy" style={{ display: "grid", gap: 6 }}>
          {items.map((item) => (
            <DsButton key={item.id} style={{ justifyContent: "space-between", width: "100%", height: "auto", minHeight: 44, whiteSpace: "normal", textAlign: "left" }} onClick={() => onPick(item)}>
              <span>{medicineLabel(item)}</span>
              <span style={{ color: isLow(item) ? "var(--ds-warn)" : "var(--ds-muted)", fontWeight: 400 }}>
                {isLow(item) ? "Sắp hết, còn" : "Còn"} {item.sellableQuantity} {item.unit}
              </span>
            </DsButton>
          ))}
        </div>
        {found.data && !items.length ? <p className="ds-hint" style={{ margin: 0 }}>Không có thuốc nào khớp.</p> : null}
        {onCreate ? (
          <DsButton onClick={() => onCreate(search.trim())}>
            <Plus aria-hidden="true" />
            {search.trim() ? `Không thấy? Tạo thuốc mới "${search.trim()}"` : "Không thấy? Tạo thuốc mới"}
          </DsButton>
        ) : null}
      </div>
    </DsDialog>
  );
}

/** Bước 2: khai số lượng và lô, thấy ngay số còn sau khi nhập. */
function ReceiptForm({ medicine, onDone, onBack, onClose }: DialogProps & { onDone: (receipt: Receipt) => void; onBack?: () => void }) {
  const [quantity, setQuantity] = useState("");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const batches = useBatches(medicine.id);
  const { unit, sellableQuantity: left } = medicine;
  const receive = useStockAction<void, { stockQuantity: number }>(
    null,
    () =>
      apiRequest<{ stockQuantity: number }>(`/dashboard/pharmacy/medicines/${medicine.id}/receipts`, {
        method: "POST",
        body: { quantity: Number(quantity), reason: "Nhập kho", batchNumber: batch.trim() || null, expiryDate: expiry || null },
      }),
    // Số máy chủ trả về gồm cả thuốc hết hạn chưa bỏ, nên trừ ra để khớp số cấp được ở danh sách.
    (result) => onDone({ quantity: Number(quantity), batch: batch.trim(), expiry, left: result.stockQuantity - medicine.expiredQuantity }),
  );
  const { block, warning, after } = receiptCheck({ quantity, batch, expiry, stock: left, today: getVietnamDateInput() });
  const stillLow = after !== null && isLow({ sellableQuantity: after, minStock: medicine.minStock });
  // Lô đã có trong kho thì hạn dùng phải giống lần nhập trước, nên điền sẵn.
  const reuseExpiry = () => {
    const known = batches.data?.items.find((item) => item.batchNumber === batch.trim());
    if (known && !expiry) setExpiry(known.expiryDate);
  };
  return (
    <StockForm title={`Nhập thuốc ${medicineLabel(medicine)}`} submitLabel={after === null ? "Nhập vào kho" : `Nhập ${Number(quantity)} ${unit} vào kho`} busy={receive.isPending} block={block} onClose={onClose} onBack={onBack} onSubmit={() => receive.mutate()}>
      <ReceiveSteps current={1} />
      <HelpInput
        id="receipt-qty"
        label={`Số lượng nhập (${unit})`}
        hint={unit === "hộp" ? "Đếm số hộp nhận được." : `Đếm theo ${unit}, không phải theo hộp.`}
        placeholder="Ví dụ: 200"
        required
        type="number"
        inputMode="numeric"
        min={1}
        autoFocus
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
      />
      <div className="ds-grid-fields">
        <HelpInput id="receipt-batch" label="Số lô" hint='Trên vỏ hộp, sau chữ "Số lô SX" hoặc "LOT".' placeholder="Ví dụ: A2401" value={batch} onChange={(event) => setBatch(event.target.value)} onBlur={reuseExpiry} />
        <DsField label="Hạn dùng" htmlFor="receipt-expiry" hint='Trên vỏ hộp, sau chữ "HD" hoặc "EXP".'>
          <VietnamDateInput id="receipt-expiry" describedBy="receipt-expiry-hint" placeholder="ngày/tháng/năm" value={expiry} onChange={setExpiry} ariaLabel="Hạn dùng" className="ds-input" />
        </DsField>
      </div>
      <p className="ds-hint" style={{ margin: 0 }}>Nên khai cả số lô và hạn dùng để hệ thống lấy lô gần hết hạn trước khi cấp.</p>
      {warning ? <DsNotice tone="warn">{warning}</DsNotice> : null}
      <DsNotice tone="info">
        <span>
          {after === null ? (
            <>
              Đang còn <strong>{left}</strong> {unit}.
            </>
          ) : (
            <>
              Đang còn {left} + nhập {Number(quantity)} = <strong>{after} {unit}</strong>
              {stillLow ? `. Vẫn ở mức sắp hết (mức nhắc ${medicine.minStock}), bạn vẫn nhập được.` : ""}
            </>
          )}
        </span>
      </DsNotice>
    </StockForm>
  );
}

/** Bước 3: kết quả đã ghi vào kho. */
function ReceiptDone({ medicine, receipt, onNext, onClose }: DialogProps & { receipt: Receipt; onNext: () => void }) {
  const { unit, minStock } = medicine;
  const note = stockNote({ sellableQuantity: receipt.left, minStock, unit });
  return (
    <DsDialog open size="md" title={`Đã nhập ${medicineLabel(medicine)}`} onOpenChange={(open) => (open ? undefined : onClose())}>
      <div style={{ display: "grid", gap: 14 }}>
        <ReceiveSteps current={2} />
        <DsNotice tone="good">
          <span role="status">
            Đã nhập {receipt.quantity} {unit} {medicineLabel(medicine)} vào kho.
          </span>
        </DsNotice>
        <dl className="ds-kv">
          <div>
            <dt>Trong kho hiện có</dt>
            <dd>
              {receipt.left} {unit}
            </dd>
          </div>
          <div>
            <dt>Số lô</dt>
            <dd>{receipt.batch ? `${receipt.batch}, hạn dùng ${isoToDate(receipt.expiry)}` : "Không khai"}</dd>
          </div>
        </dl>
        {note ? <DsNotice tone="warn">{note}</DsNotice> : null}
        <p className="ds-hint" style={{ margin: 0 }}>Nhập nhầm? Mở thuốc này trong danh sách rồi bấm Đếm lại kho.</p>
        <div className="ds-form-actions">
          <DsButton onClick={onClose}>Đóng</DsButton>
          <DsButton variant="primary" autoFocus onClick={onNext}>
            Nhập thuốc khác
          </DsButton>
        </div>
      </div>
    </DsDialog>
  );
}

const emptyForm = { code: "", name: "", unit: "", strength: "", dosageForm: "", activeIngredient: "", minStock: "", unitPrice: "" };
type FormKey = keyof typeof emptyForm;
type FormField = { key: FormKey; label: string; hint: string; example: string; required?: boolean; number?: boolean };
const mainFields: FormField[] = [
  { key: "name", label: "Tên thuốc", hint: "Tên in trên vỏ hộp, chưa gồm hàm lượng.", example: "Paracetamol", required: true },
  { key: "code", label: "Mã thuốc", hint: "Mã riêng để tìm nhanh, không trùng thuốc khác.", example: "PARA500", required: true },
  { key: "unit", label: "Đơn vị", hint: "Đơn vị nhỏ nhất khi cấp: viên, gói, ống.", example: "viên", required: true },
  { key: "minStock", label: "Báo sắp hết khi còn", hint: "Chỉ để nhắc nhập thêm, không chặn nhập.", example: "100", number: true },
];
const moreFields: FormField[] = [
  { key: "strength", label: "Hàm lượng", hint: "Lượng thuốc trong một đơn vị.", example: "500mg" },
  { key: "dosageForm", label: "Dạng thuốc", hint: "Viên nén, viên nang, dung dịch.", example: "Viên nén" },
  { key: "activeIngredient", label: "Hoạt chất", hint: "Chất có tác dụng, in dưới tên thuốc.", example: "Paracetamol" },
  { key: "unitPrice", label: "Giá bán mỗi đơn vị (đồng)", hint: "Để 0 nếu không tính tiền.", example: "1500", number: true },
];

export function CreateMedicineDialog({ initialName = "", receiving = false, onCreated, onBack, onClose }: { initialName?: string; receiving?: boolean; onCreated?: (medicine: Medicine) => void; onBack?: () => void; onClose: () => void }) {
  const [form, setForm] = useState({ ...emptyForm, name: initialName });
  const create = useStockAction<void, Medicine>(
    "Đã tạo thuốc",
    () =>
      apiRequest<Medicine>("/dashboard/pharmacy/medicines", {
        method: "POST",
        body: {
          ...form,
          strength: form.strength || null,
          dosageForm: form.dosageForm || null,
          activeIngredient: form.activeIngredient || null,
          minStock: Number(form.minStock),
          unitPrice: Number(form.unitPrice),
        },
      }),
    // Thuốc vừa tạo chưa có hàng nên máy chủ chưa trả các số tính theo lô.
    (medicine) => (onCreated ? onCreated({ ...medicine, sellableQuantity: medicine.stockQuantity, expiredQuantity: 0, nearestExpiry: null }) : onClose()),
  );
  const block = form.code.trim() && form.name.trim() && form.unit.trim() ? priceCheck(form.unitPrice, form.minStock) : "Cần tên, mã và đơn vị của thuốc";
  const field = ({ key, label, hint, example, required, number }: FormField) => (
    <HelpInput
      key={key}
      id={`med-${key}`}
      label={label}
      hint={hint}
      placeholder={`Ví dụ: ${example}`}
      required={required}
      list={key === "unit" ? "med-units" : undefined}
      {...(number ? { type: "number", inputMode: "numeric" as const, min: 0 } : {})}
      value={form[key]}
      onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
    />
  );
  return (
    <StockForm title="Tạo thuốc mới" submitLabel={receiving ? "Tạo và khai lô hàng" : "Tạo thuốc"} busy={create.isPending} block={block} onClose={onClose} onBack={onBack} onSubmit={() => create.mutate()}>
      {receiving ? <ReceiveSteps current={0} /> : null}
      <div className="ds-grid-fields">{mainFields.map(field)}</div>
      <details>
        <summary style={{ cursor: "pointer", fontWeight: 600, padding: "8px 0" }}>Thông tin thêm: hàm lượng, dạng thuốc, hoạt chất, giá bán</summary>
        <div className="ds-grid-fields">{moreFields.map(field)}</div>
      </details>
      {Number(form.unitPrice) > 0 ? null : <p className="ds-hint" style={{ margin: 0 }}>Chưa có giá bán: thuốc này sẽ không tính tiền. Có thể sửa sau.</p>}
      <datalist id="med-units">
        {["viên", "gói", "ống", "chai", "lọ", "tuýp"].map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
    </StockForm>
  );
}
