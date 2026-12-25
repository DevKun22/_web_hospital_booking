"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsField, DsInput, DsLoading, DsNotice, DsPane, DsStatusPill, useActionToast } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { formatVietnamDate, formatVietnamDateTime } from "@/lib/date";
import { useRefreshVisitData } from "@/lib/live-query";
import { paymentState, pharmacyPrescriptionKey, usePharmacyPrescription, usePharmacyQueue, type QueueItem, type QueuePrescription } from "@/lib/pharmacy-queue";

const dosageText = (item: QueueItem) => [item.dosage, item.frequency, item.duration].filter(Boolean).join(" · ") || "Chưa có liều dùng";

/** Số lượng luôn đếm theo đơn vị của kho; thuốc ngoài danh mục thì theo chữ trong đơn. */
const unitOf = (item: QueueItem) => item.medicine?.unit ?? item.unit ?? "";

const issueText = (item: QueueItem) => {
  const unit = unitOf(item);
  if (item.stock?.issue === "SHORT") return `Không đủ thuốc còn hạn, trong kho còn ${item.stock.available} ${unit}`;
  if (item.stock?.issue === "INACTIVE") return "Thuốc đã ngừng sử dụng, cần báo bác sĩ đổi thuốc";
  if (item.stock?.issue === "NO_QUANTITY") return "Đơn chưa ghi số lượng, cần báo bác sĩ bổ sung";
  return "";
};

/** Dòng dưới tên thuốc: đã cấp, người khám tự mua, hay sẽ lấy từ lô nào. */
function SourceLine({ item }: { item: QueueItem }) {
  const note = item.fulfillmentNote ? ` · ${item.fulfillmentNote}` : "";
  if (item.fulfillmentStatus === "DISPENSED") return <small>Đã cấp {item.dispensedQuantity} {unitOf(item)}</small>;
  if (item.fulfillmentStatus === "OUT_OF_STOCK") return <small>Kho hết thuốc, người khám mua ngoài{note}</small>;
  if (!item.stock) return <small>Người khám tự mua, không lấy từ kho{note}</small>;
  const issue = issueText(item);
  if (issue) return <small style={{ color: "var(--ds-bad)" }}>{issue}</small>;
  const lots = item.stock.lots.map((lot) => `${lot.quantity} từ lô ${lot.batchNumber}, hạn ${formatVietnamDate(lot.expiryDate)}`);
  if (item.stock.unbatched > 0) lots.push(`${item.stock.unbatched} chưa gắn lô`);
  return (
    <small>
      Lấy {lots.join("; ")} · kho còn {item.stock.available} {unitOf(item)}
    </small>
  );
}

/** Kiểm tra và cấp một đơn. Cấp xong giữ hộp lại để đối chiếu và chuyển thẳng sang đơn tiếp theo. */
export function DispenseDialog({ id, canDispense, onClose, onOpen }: { id: string; canDispense: boolean; onClose: () => void; onOpen: (id: string) => void }) {
  const query = usePharmacyPrescription(id);
  const order = query.data;
  if (!order) {
    return (
      <DsPane title="Đơn thuốc" onClose={onClose}>
        {query.error ? <DsNotice tone="bad">{query.error instanceof Error ? query.error.message : "Không tải được đơn thuốc"}</DsNotice> : <DsLoading />}
      </DsPane>
    );
  }
  return <OrderPane order={order} canDispense={canDispense} onClose={onClose} onOpen={onOpen} />;
}

function OrderPane({ order, canDispense, onClose, onOpen }: { order: QueuePrescription; canDispense: boolean; onClose: () => void; onOpen: (id: string) => void }) {
  const queryClient = useQueryClient();
  const refreshVisits = useRefreshVisitData();
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const dispense = useMutation({
    mutationFn: () => apiRequest<QueuePrescription>(`/dashboard/pharmacy/prescriptions/${order.id}/dispense`, { method: "POST", body: { confirmed, note: note.trim() || null } }),
    onSuccess: (dispensed) => {
      // Máy chủ đã trả đơn sau khi cấp: hiện ngay, các danh sách tải lại sau.
      queryClient.setQueryData(pharmacyPrescriptionKey(order.id), dispensed);
      void refreshVisits();
    },
  });
  useActionToast({ notice: dispense.isSuccess ? "Đã cấp thuốc và trừ kho" : "", error: dispense.error instanceof Error ? dispense.error.message : "" });

  const { appointment, group } = order;
  const payment = paymentState(order);
  const done = group === "DISPENSED";
  const blockReason = !payment.ok
    ? `${payment.label}, chưa cấp được`
    : order.stockIssueCount > 0
      ? "Có thuốc chưa cấp được. Nhập thêm thuốc, hoặc báo bác sĩ đổi thuốc hay cho người khám tự mua"
      : !confirmed
        ? "Đánh dấu đã đối chiếu trước khi cấp"
        : "";

  return (
    <DsPane
      wide
      bodyClassName="ds-pane__body ds-pane__body--flush"
      title={appointment.patientName}
      badge={<DsStatusPill tone={done ? "good" : payment.tone}>{done ? "Đã cấp" : payment.label}</DsStatusPill>}
      onClose={onClose}
    >
      <div style={{ padding: "12px 20px 0", color: "var(--ds-muted)", fontSize: 13 }}>
        Đơn {order.prescriptionCode} · {order.patient.phone || "không có số điện thoại"} · khám {formatVietnamDate(appointment.appointmentDate)} lúc {appointment.startTime} ·{" "}
        {[order.doctor.title, order.doctor.user.fullName].filter(Boolean).join(" ")}
        {appointment.patientName !== order.patient.fullName ? ` · người đặt hộ: ${order.patient.fullName}` : ""}
      </div>
      {appointment.allergies ? (
        <div style={{ padding: "12px 20px 0" }}>
          <DsNotice tone="bad">
            <span>
              <strong>Dị ứng đã khai báo:</strong> {appointment.allergies}
            </span>
          </DsNotice>
        </div>
      ) : null}
      {order.note ? (
        <div style={{ padding: "12px 20px 0" }}>
          <DsNotice>
            <span>
              <strong>Bác sĩ dặn:</strong> {order.note}
            </span>
          </DsNotice>
        </div>
      ) : null}

      <div className="ds-editor">
        <div className="ds-editor__col">
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Thuốc trong đơn ({order.items.length})</h3>
            </div>
            {order.items.map((item) => (
              <div key={item.id} className="ds-labrow">
                <div className="ds-labrow__main">
                  <strong>{item.medicineName}</strong>
                  <small>{dosageText(item)}</small>
                  {item.instruction ? <small>{item.instruction}</small> : null}
                  <SourceLine item={item} />
                </div>
                <strong style={{ whiteSpace: "nowrap" }}>
                  {item.quantity ?? "—"} {unitOf(item)}
                </strong>
              </div>
            ))}
          </div>
        </div>

        <div className="ds-editor__col">
          {done ? (
            <DispensedCard order={order} offerNext={dispense.isSuccess} onOpen={onOpen} onClose={onClose} />
          ) : canDispense ? (
            <div className="ds-card">
              <div className="ds-card__head">
                <h3>Cấp thuốc</h3>
              </div>
              <div className="ds-card__body">
                <label className="ds-check" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} style={{ marginTop: 3 }} />
                  <span>Đã đối chiếu dị ứng, liều dùng và thuốc đúng với đơn của bác sĩ.</span>
                </label>
                <DsField label="Ghi chú (không bắt buộc)" htmlFor="dispense-note">
                  <DsInput id="dispense-note" value={note} onChange={(event) => setNote(event.target.value)} />
                </DsField>
                <DsButton variant="primary" disabled={Boolean(blockReason)} loading={dispense.isPending} onClick={() => dispense.mutate()}>
                  Cấp thuốc
                </DsButton>
                {blockReason ? <p className="ds-hint" style={{ margin: 0 }}>{blockReason}.</p> : null}
              </div>
            </div>
          ) : (
            <DsNotice tone="info">Tài khoản chỉ được xem hàng đợi, chưa có quyền cấp thuốc.</DsNotice>
          )}
        </div>
      </div>
    </DsPane>
  );
}

function DispensedCard({ order, offerNext, onOpen, onClose }: { order: QueuePrescription; offerNext: boolean; onOpen: (id: string) => void; onClose: () => void }) {
  return (
    <div className="ds-card">
      <div className="ds-card__head">
        <h3>Đã cấp thuốc</h3>
      </div>
      <div className="ds-card__body">
        <p style={{ margin: 0 }}>
          {formatVietnamDateTime(order.dispensedAt)}
          {order.dispensedBy ? ` · ${order.dispensedBy.fullName}` : ""}
        </p>
        {order.dispenseNote ? <p style={{ margin: 0, color: "var(--ds-muted)" }}>{order.dispenseNote}</p> : null}
        {offerNext ? <NextOrder currentId={order.id} onOpen={onOpen} onClose={onClose} /> : null}
      </div>
    </div>
  );
}

function NextOrder({ currentId, onOpen, onClose }: { currentId: string; onOpen: (id: string) => void; onClose: () => void }) {
  const queue = usePharmacyQueue({ group: "READY", limit: 2 });
  const next = queue.data?.items.find((item) => item.id !== currentId);
  if (queue.isLoading) return null;
  return next ? (
    <DsButton variant="primary" onClick={() => onOpen(next.id)}>
      Đơn tiếp theo: {next.appointment.patientName}
    </DsButton>
  ) : (
    <DsButton onClick={onClose}>Hết đơn cấp được ngay, về hàng đợi</DsButton>
  );
}
