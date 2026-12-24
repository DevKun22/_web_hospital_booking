"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DsButton, DsLoading, DsNotice, DsPane, DsStatusPill, useConfirm } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatVietnamDateTime } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import { liveQuery } from "@/lib/live-query";
import { can } from "@/lib/permissions";
import { batchLabel, batchTone, isLow, isoToDate, medicineLabel, movementLabel, type Batch, type BatchList, type Medicine, type Movement } from "./medicine-model";
import { AdjustDialog, PriceDialog, ReceiveDialog, useStockAction } from "./stock-dialogs";

const emptyStyle = { margin: 0, padding: 14, color: "var(--ds-muted)" };

/** Lô thuốc và sổ kho của một thuốc; nhập, điều chỉnh và sửa giá mở hộp riêng. */
export function MedicineDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<"receive" | "adjust" | "price" | null>(null);
  const path = `/dashboard/pharmacy/medicines/${id}`;
  const medicineQuery = useQuery({ queryKey: ["dashboard", "pharmacy", "medicine", id], queryFn: () => apiRequest<Medicine>(path), ...liveQuery });
  const batches = useQuery({ queryKey: ["dashboard", "pharmacy", "batches", id], queryFn: () => apiRequest<BatchList>(`${path}/batches`), ...liveQuery });
  const movements = useQuery({
    queryKey: ["dashboard", "pharmacy", "movements", id],
    queryFn: () => apiRequest<{ items: Movement[] }>(`${path}/movements`, { query: { limit: 30 } }),
    ...liveQuery,
  });
  // Hủy cả số còn lại của một lô (hết hạn hoặc hỏng): ghi vào sổ kho như một điều chỉnh theo lô.
  const writeOff = useStockAction(
    "Đã hủy lô thuốc",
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
      title: `Hủy lô ${batch.batchNumber}?`,
      message: `${batch.quantity} ${medicine.unit} còn lại của lô này sẽ bị trừ khỏi kho và ghi vào sổ kho. Sổ kho không sửa hay xóa được.`,
      confirmLabel: "Hủy lô",
      cancelLabel: "Giữ lại",
      tone: "danger",
    });
    if (agreed) writeOff.mutate(batch);
  };
  const closeDialog = () => setDialog(null);

  return (
    <DsPane
      wide
      bodyClassName="ds-pane__body ds-pane__body--flush"
      title={medicineLabel(medicine)}
      badge={
        <DsStatusPill tone={isLow(medicine) ? "warn" : "good"}>
          Cấp được {medicine.sellableQuantity} {medicine.unit}
        </DsStatusPill>
      }
      onClose={onClose}
      footer={
        <>
          {can(user, "pharmacy.catalog") ? <DsButton onClick={() => setDialog("price")}>Sửa giá</DsButton> : null}
          {canAdjust ? <DsButton onClick={() => setDialog("adjust")}>Điều chỉnh tồn</DsButton> : null}
          {can(user, "pharmacy.receive") ? (
            <DsButton variant="primary" onClick={() => setDialog("receive")}>
              Nhập kho
            </DsButton>
          ) : null}
        </>
      }
    >
      <div style={{ padding: "12px 20px 0", color: "var(--ds-muted)", fontSize: 13 }}>
        {[medicine.code, medicine.dosageForm, medicine.activeIngredient, `tối thiểu ${medicine.minStock} ${medicine.unit}`, medicine.unitPrice > 0 ? `${formatCurrency(medicine.unitPrice)} / ${medicine.unit}` : "không tính tiền"]
          .filter(Boolean)
          .join(" · ")}
      </div>
      <div className="ds-editor">
        <div className="ds-card">
          <div className="ds-card__head">
            <h3>Lô thuốc</h3>
          </div>
          {batches.isLoading ? <DsLoading /> : null}
          {batches.data && !batches.data.items.length ? <p style={emptyStyle}>Chưa có lô nào. Nhập kho kèm số lô và hạn dùng để theo dõi.</p> : null}
          {batches.data?.items.map((batch) => (
            <div key={batch.id} className="ds-labrow" style={{ flexWrap: "wrap" }}>
              <div className="ds-labrow__main">
                <strong>
                  Lô {batch.batchNumber} · {batch.quantity} {medicine.unit}
                </strong>
                <small>
                  Hạn {isoToDate(batch.expiryDate)} · {batch.daysLeft < 0 ? `quá hạn ${-batch.daysLeft} ngày` : `còn ${batch.daysLeft} ngày`}
                </small>
              </div>
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <DsStatusPill tone={batchTone[batch.status]}>{batchLabel[batch.status]}</DsStatusPill>
                {canAdjust && batch.quantity > 0 ? (
                  <DsButton variant="ghost" disabled={writeOff.isPending} onClick={() => void askWriteOff(batch)}>
                    Hủy lô
                  </DsButton>
                ) : null}
              </span>
            </div>
          ))}
          {batches.data && batches.data.summary.unbatchedQuantity > 0 ? (
            <p style={emptyStyle}>
              {batches.data.summary.unbatchedQuantity} {medicine.unit} chưa gắn lô.
            </p>
          ) : null}
        </div>

        <div className="ds-card">
          <div className="ds-card__head">
            <h3>Sổ kho gần đây</h3>
          </div>
          {movements.isLoading ? <DsLoading /> : null}
          {movements.data && !movements.data.items.length ? <p style={emptyStyle}>Chưa có biến động nào.</p> : null}
          {movements.data?.items.map((move) => (
            <div key={move.id} className="ds-labrow">
              <div className="ds-labrow__main">
                <strong>
                  {movementLabel[move.type]}
                  {move.prescriptionItem ? ` · đơn ${move.prescriptionItem.prescription.prescriptionCode}` : ""}
                  {move.batch ? ` · lô ${move.batch.batchNumber}` : ""}
                </strong>
                {move.reason && move.reason !== movementLabel[move.type] ? <small>{move.reason}</small> : null}
                <small>
                  {formatVietnamDateTime(move.createdAt)} · {move.actor.fullName}
                </small>
              </div>
              <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <strong style={{ color: move.quantity > 0 ? "var(--ds-good)" : "var(--ds-bad)" }}>
                  {move.quantity > 0 ? "+" : ""}
                  {move.quantity}
                </strong>
                <div style={{ fontSize: 12, color: "var(--ds-muted)" }}>còn {move.balanceAfter}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      {dialog === "receive" ? <ReceiveDialog medicine={medicine} onClose={closeDialog} /> : null}
      {dialog === "adjust" ? <AdjustDialog medicine={medicine} onClose={closeDialog} /> : null}
      {dialog === "price" ? <PriceDialog medicine={medicine} onClose={closeDialog} /> : null}
    </DsPane>
  );
}
