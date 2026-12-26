"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { DsButton, DsLoading, DsNotice, DsPane, DsStatusPill, useConfirm } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatVietnamDateTime } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import { liveQuery } from "@/lib/live-query";
import { can } from "@/lib/permissions";
import { stockNote } from "@/lib/stock-entry";
import { batchLabel, batchTone, isoToDate, medicineLabel, movementText, type Batch, type BatchList, type Medicine, type Movement } from "./medicine-model";
import { ReceiveDialog } from "./receive-dialog";
import { CountDialog, PriceDialog, useStockAction } from "./stock-dialogs";

const emptyStyle = { margin: 0, padding: 14, color: "var(--ds-muted)" };

/** Số còn trong kho, các lô và lịch sử của một thuốc; nhập thêm, đếm lại kho và sửa giá mở hộp riêng. */
export function MedicineDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<"receive" | "count" | "price" | null>(null);
  const path = `/dashboard/pharmacy/medicines/${id}`;
  const medicineQuery = useQuery({ queryKey: ["dashboard", "pharmacy", "medicine", id], queryFn: () => apiRequest<Medicine>(path), ...liveQuery });
  const batches = useQuery({ queryKey: ["dashboard", "pharmacy", "batches", id], queryFn: () => apiRequest<BatchList>(`${path}/batches`), ...liveQuery });
  const movements = useQuery({
    queryKey: ["dashboard", "pharmacy", "movements", id],
    queryFn: () => apiRequest<{ items: Movement[] }>(`${path}/movements`, { query: { limit: 30 } }),
    ...liveQuery,
  });
  // Hủy cả số còn lại của một lô (hết hạn hoặc hỏng): ghi vào lịch sử như một điều chỉnh theo lô.
  const writeOff = useStockAction(
    "Đã bỏ lô thuốc",
    (batch: Batch) =>
      apiRequest(`${path}/adjustments`, {
        method: "POST",
        body: { delta: -batch.quantity, reason: batch.status === "EXPIRED" ? "Hủy thuốc hết hạn" : "Hủy thuốc theo lô", batchId: batch.id },
      }),
    () => undefined,
  );

  const medicine = medicineQuery.data;
  if (!medicine) {
    return (
      <DsPane title="Thuốc" onClose={onClose}>
        {medicineQuery.error ? <DsNotice tone="bad">{medicineQuery.error instanceof Error ? medicineQuery.error.message : "Không tải được thuốc"}</DsNotice> : <DsLoading />}
      </DsPane>
    );
  }
  const canAdjust = can(user, "pharmacy.adjust");
  const askWriteOff = async (batch: Batch) => {
    const agreed = await confirm({
      title: `Bỏ lô ${batch.batchNumber}?`,
      message: `${batch.quantity} ${medicine.unit} còn lại của lô này sẽ bị trừ khỏi kho và ghi vào lịch sử. Dòng lịch sử không sửa hay xóa được.`,
      confirmLabel: "Bỏ lô này",
      cancelLabel: "Giữ lại",
      tone: "danger",
    });
    if (agreed) writeOff.mutate(batch);
  };
  const note = stockNote(medicine);
  const facts = [
    ["Mã thuốc", medicine.code],
    ["Dạng thuốc", medicine.dosageForm],
    ["Hoạt chất", medicine.activeIngredient],
    ["Giá bán", medicine.unitPrice > 0 ? `${formatCurrency(medicine.unitPrice)} / ${medicine.unit}` : "Không tính tiền"],
    ["Báo sắp hết khi còn", `${medicine.minStock} ${medicine.unit}`],
  ] as const;
  const closeDialog = () => setDialog(null);

  return (
    <DsPane
      wide
      bodyClassName="ds-pane__body ds-pane__body--flush"
      title={medicineLabel(medicine)}
      onClose={onClose}
      footer={
        <>
          {can(user, "pharmacy.catalog") ? <DsButton onClick={() => setDialog("price")}>Sửa giá và mức nhắc</DsButton> : null}
          {canAdjust ? <DsButton onClick={() => setDialog("count")}>Đếm lại kho</DsButton> : null}
        </>
      }
    >
      <div style={{ padding: "16px 20px 0", display: "grid", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div className="ds-hint">Còn trong kho, cấp được</div>
            <strong style={{ fontSize: 24, lineHeight: 1.25 }}>
              {medicine.sellableQuantity} {medicine.unit}
            </strong>
          </div>
          {can(user, "pharmacy.receive") ? (
            <DsButton variant="primary" onClick={() => setDialog("receive")}>
              <Plus aria-hidden="true" />
              Nhập thêm
            </DsButton>
          ) : null}
        </div>
        {note ? <DsNotice tone={medicine.sellableQuantity > 0 ? "warn" : "bad"}>{note}</DsNotice> : null}
        {medicine.expiredQuantity > 0 ? (
          <DsNotice tone="bad">
            Còn {medicine.expiredQuantity} {medicine.unit} đã hết hạn, không cấp được. Bỏ lô đó để kho khớp thực tế.
          </DsNotice>
        ) : null}
        <dl className="ds-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "Chưa khai"}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="ds-editor">
        <div className="ds-card">
          <div className="ds-card__head">
            <h3>Các lô đang có</h3>
          </div>
          {batches.isLoading ? <DsLoading /> : null}
          {batches.data && !batches.data.items.length ? <p style={emptyStyle}>Chưa có lô nào. Khi nhập thuốc, khai số lô và hạn dùng để theo dõi.</p> : null}
          {batches.data?.items.map((batch) => (
            <div key={batch.id} className="ds-labrow" style={{ flexWrap: "wrap" }}>
              <div className="ds-labrow__main">
                <strong>
                  Số lô {batch.batchNumber} · {batch.quantity} {medicine.unit}
                </strong>
                <small>
                  Hạn dùng {isoToDate(batch.expiryDate)} · {batch.daysLeft < 0 ? `quá hạn ${-batch.daysLeft} ngày` : `còn ${batch.daysLeft} ngày`}
                </small>
              </div>
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <DsStatusPill tone={batchTone[batch.status]}>{batchLabel[batch.status]}</DsStatusPill>
                {canAdjust && batch.quantity > 0 ? (
                  <DsButton variant="ghost" disabled={writeOff.isPending} onClick={() => void askWriteOff(batch)}>
                    Bỏ lô này
                  </DsButton>
                ) : null}
              </span>
            </div>
          ))}
          {batches.data && batches.data.summary.unbatchedQuantity > 0 ? (
            <p style={emptyStyle}>
              {batches.data.summary.unbatchedQuantity} {medicine.unit} nhập mà chưa khai số lô.
            </p>
          ) : null}
        </div>

        <div className="ds-card">
          <div className="ds-card__head">
            <h3>Lịch sử nhập, xuất</h3>
          </div>
          {movements.isLoading ? <DsLoading /> : null}
          {movements.data && !movements.data.items.length ? <p style={emptyStyle}>Chưa nhập hay xuất lần nào.</p> : null}
          {movements.data?.items.map((move) => (
            <div key={move.id} className="ds-labrow">
              <div className="ds-labrow__main">
                <strong>
                  {movementText(move, medicine.unit)}
                  {move.prescriptionItem ? ` cho đơn ${move.prescriptionItem.prescription.prescriptionCode}` : ""}
                </strong>
                {move.reason && move.reason !== "Nhập kho" ? <small>{move.reason}</small> : null}
                <small>
                  {formatVietnamDateTime(move.createdAt)} · {move.actor.fullName}
                  {move.batch ? ` · lô ${move.batch.batchNumber}` : ""}
                </small>
              </div>
              <span className="ds-hint" style={{ whiteSpace: "nowrap" }}>
                Sau đó còn {move.balanceAfter}
              </span>
            </div>
          ))}
        </div>
      </div>
      {dialog === "receive" ? <ReceiveDialog medicine={medicine} canCreate={can(user, "pharmacy.catalog")} onClose={closeDialog} /> : null}
      {dialog === "count" ? <CountDialog medicine={medicine} onClose={closeDialog} /> : null}
      {dialog === "price" ? <PriceDialog medicine={medicine} onClose={closeDialog} /> : null}
    </DsPane>
  );
}
