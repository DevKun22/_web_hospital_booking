"use client";

import { FormEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DsButton, DsNotice, DsStatusPill, DsTextarea, useConfirm, useToast, type ConfirmFn } from "@/components/ds";
import { availabilityLabel, availabilityTone } from "@/components/dashboard/medicine-picker";
import { PrintButton, PrintablePrescription } from "@/components/dashboard/printable-documents";
import { apiRequest } from "@/lib/api";
import { fetchDashboardPrescription } from "@/lib/dashboard-prescriptions-query";
import { queryKeys } from "@/lib/query-keys";
import { PrescriptionItemForm, buildItemPayload, emptyItemForm, isItemFormValid, toItemForm, type ItemForm } from "./prescription-item-form";
import type { Prescription, PrescriptionItem } from "@/lib/types";

// Trình soạn đơn thuốc dùng chung cho trang Đơn thuốc và phần Đơn thuốc trong hồ sơ khám: thuốc, ghi chú, phát hành,
// huỷ, và (sau khi phát hành) đánh dấu dòng kho không cấp được. Kết quả mỗi thao tác hiện bằng thông báo nổi.

const warnColor = { color: "var(--ds-warn, #b45309)" } as const;

/** Hộp xác nhận khi có dòng vượt khả năng cấp của kho: những dòng này sẽ thành "người khám tự mua" và không tính tiền. */
export const confirmShortage = async (prescription: Prescription, confirm: ConfirmFn) => {
  const shortItems = prescription.items.filter((item) => item.availability?.short);
  if (shortItems.length === 0) return { proceed: true, acknowledgeShortage: false };
  const proceed = await confirm({
    title: `Kho không đủ thuốc cho ${shortItems.length} dòng`,
    message: `${shortItems.map((item) => `- ${item.medicineName}`).join("\n")}\n\nCác dòng này sẽ được đánh dấu "người khám tự mua", không tính tiền và không chờ cấp.`,
    confirmLabel: "Vẫn phát hành",
  });
  return { proceed, acknowledgeShortage: proceed };
};

export function PrescriptionEditor({
  prescription,
  canEdit,
  onChange,
  extraActions,
}: {
  prescription: Prescription;
  canEdit: boolean;
  /** Gọi với đơn mới nhất sau mỗi thay đổi để nơi dùng cập nhật dữ liệu đang hiển thị. */
  onChange: (updated: Prescription) => void;
  /** Nút bổ sung ở thanh thao tác (ví dụ "Mở hồ sơ khám"). */
  extraActions?: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [itemOpen, setItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PrescriptionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PrescriptionItem | null>(null);
  const [itemForm, setItemForm] = useState<ItemForm>(emptyItemForm);
  // Chỉ hiện lỗi từng ô sau khi bác sĩ bấm thêm thuốc lần đầu, để form mới mở không đỏ cả màn hình.
  const [attempted, setAttempted] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  // null: ghi chú chưa sửa (hiện ghi chú đã lưu).
  const [noteDraft, setNoteDraft] = useState<string | null>(null);

  const isDraft = prescription.status === "DRAFT";
  const editable = canEdit && isDraft;
  const note = noteDraft ?? prescription.note ?? "";
  const dirtyNote = noteDraft !== null && noteDraft.trim() !== (prescription.note || "").trim();
  const canResolve = canEdit && prescription.status === "ISSUED" && prescription.dispenseStatus !== "DISPENSED";

  const resetItemEditor = () => {
    setItemOpen(false);
    setEditingItem(null);
    setDeleteTarget(null);
    setItemForm(emptyItemForm);
    setAttempted(false);
  };

  const refreshLists = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardPrescriptions }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardPrescription(prescription.id) }),
      queryClient.invalidateQueries({ queryKey: ["dashboard", "medical-records"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard", "appointments"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardOverview }),
    ]);

  // Chạy một thao tác gọi máy chủ: khóa nút, báo kết quả bằng thông báo nổi, cập nhật đơn và các danh sách liên quan.
  const run = async (action: () => Promise<Prescription | void>, successMessage: string, failMessage: string) => {
    setBusy(true);
    try {
      const updated = await action();
      if (updated) onChange(updated);
      toast.success(successMessage);
      await refreshLists();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : failMessage);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editable) return;
    setAttempted(true);
    if (!isItemFormValid(itemForm)) return;
    const editing = editingItem;
    const ok = await run(
      () =>
        apiRequest<Prescription>(editing ? `/dashboard/prescriptions/${prescription.id}/items/${editing.id}` : `/dashboard/prescriptions/${prescription.id}/items`, {
          method: editing ? "PATCH" : "POST",
          body: buildItemPayload(itemForm, editing ? editing.sortOrder : prescription.items.length),
        }),
      editing ? "Đã cập nhật thuốc" : "Đã thêm thuốc",
      "Không lưu được thuốc",
    );
    if (ok) resetItemEditor();
  };

  const deleteItem = async () => {
    if (!editable || !deleteTarget) return;
    const target = deleteTarget;
    const ok = await run(
      async () => {
        await apiRequest<PrescriptionItem>(`/dashboard/prescriptions/${prescription.id}/items/${target.id}`, { method: "DELETE" });
        return fetchDashboardPrescription(prescription.id);
      },
      "Đã xoá thuốc",
      "Không xoá được thuốc",
    );
    if (ok) setDeleteTarget(null);
  };

  const saveNote = async () => {
    if (!editable) return;
    const ok = await run(
      () => apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}`, { method: "PATCH", body: { note: note.trim() || null } }),
      "Đã lưu ghi chú đơn",
      "Không cập nhật được đơn thuốc",
    );
    if (ok) setNoteDraft(null);
  };

  const issue = async () => {
    const { proceed, acknowledgeShortage } = await confirmShortage(prescription, confirm);
    if (!proceed) return;
    const ok = await run(
      () =>
        apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}/issue`, {
          method: "PATCH",
          body: acknowledgeShortage ? { acknowledgeShortage: true } : undefined,
        }),
      "Đã phát hành đơn",
      "Không phát hành được đơn",
    );
    if (ok) resetItemEditor();
  };

  const cancel = async () => {
    const ok = await run(() => apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}/cancel`, { method: "PATCH" }), "Đã huỷ đơn thuốc", "Không huỷ được đơn thuốc");
    if (ok) setConfirmCancel(false);
  };

  // Đơn nháp: bác sĩ quyết định ngay lúc kê dòng nào người khám tự mua ngoài (kho hết hoặc thuốc không cấp tại cơ sở).
  const setBuyOutside = (item: PrescriptionItem, buyOutside: boolean) =>
    run(
      () => apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}/items/${item.id}`, { method: "PATCH", body: { buyOutside } }),
      buyOutside ? "Đã đánh dấu mua ngoài" : "Đã chuyển lại cấp từ kho",
      "Không cập nhật được dòng thuốc",
    );

  // Đơn đã phát hành mà kho không cấp được dòng này (hết hàng sau lúc kê, hoặc người khám tự mua): bác sĩ đánh dấu,
  // tiền thuốc dòng đó được gỡ khỏi hóa đơn chưa thu (hóa đơn đã thu thì chuyển sang luồng hoàn tiền thuốc).
  const resolveItem = async (item: PrescriptionItem, status: "OUTSIDE" | "OUT_OF_STOCK") => {
    const label = status === "OUTSIDE" ? "người khám tự mua" : "kho hết thuốc, người khám mua ngoài";
    const agreed = await confirm({
      title: `Đánh dấu "${item.medicineName}" là ${label}?`,
      message: "Dòng này sẽ không tính tiền và dược sĩ không cấp. Không hoàn tác được.",
      confirmLabel: "Đánh dấu",
      tone: "danger",
    });
    if (!agreed) return;
    await run(
      () => apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}/items/${item.id}/fulfillment`, { method: "PATCH", body: { status } }),
      "Đã cập nhật dòng thuốc",
      "Không cập nhật được dòng thuốc",
    );
  };


  return (
    <>
      <div className="ds-savebar" style={{ borderTop: 0, position: "static", paddingTop: 12 }}>
        {editable ? (
          <DsButton
            variant="primary"
            disabled={prescription.items.length === 0 || dirtyNote}
            loading={busy}
            title={prescription.items.length === 0 ? "Cần thêm ít nhất 1 thuốc" : dirtyNote ? "Lưu ghi chú trước khi phát hành" : undefined}
            onClick={() => void issue()}
          >
            Phát hành đơn
          </DsButton>
        ) : null}
        {prescription.status === "ISSUED" ? (
          <>
            <PrintButton label="In đơn thuốc" />
            <PrintablePrescription prescription={prescription} />
          </>
        ) : null}
        {extraActions}
        <span style={{ flex: 1 }} />
        {canEdit && prescription.status !== "CANCELLED" ? (
          confirmCancel ? (
            <>
              <span style={{ fontSize: 13 }}>Huỷ đơn này?</span>
              <DsButton variant="danger" loading={busy} onClick={() => void cancel()}>
                Huỷ đơn
              </DsButton>
              <DsButton onClick={() => setConfirmCancel(false)}>Giữ lại</DsButton>
            </>
          ) : (
            <DsButton variant="ghost" disabled={busy} onClick={() => setConfirmCancel(true)}>
              Huỷ đơn
            </DsButton>
          )
        ) : null}
      </div>
      {editable && prescription.items.length === 0 ? (
        <div style={{ padding: "0 16px" }}>
          <DsNotice tone="warn">Đơn chưa có thuốc. Thêm ít nhất 1 thuốc để phát hành.</DsNotice>
        </div>
      ) : null}

      <div className="ds-editor">
        <div className="ds-editor__col">
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Thuốc trong đơn ({prescription.items.length})</h3>
              {editable && !itemOpen ? (
                <DsButton
                  onClick={() => {
                    setEditingItem(null);
                    setDeleteTarget(null);
                    setItemForm(emptyItemForm);
                    setItemOpen(true);
                  }}
                >
                  Thêm thuốc
                </DsButton>
              ) : null}
            </div>
            {prescription.items.length === 0 && !itemOpen ? <p style={{ margin: 0, padding: 14, color: "var(--ds-muted)" }}>Chưa có thuốc.</p> : null}
            {prescription.items.map((item) => (
              <div key={item.id} className="ds-labrow">
                <div className="ds-labrow__main">
                  <strong>
                    {item.medicineName}
                    {item.availability ? (
                      <>
                        {" "}
                        <DsStatusPill tone={availabilityTone[item.availability.level]}>{availabilityLabel[item.availability.level]}</DsStatusPill>
                      </>
                    ) : null}
                  </strong>
                  {editable && item.availability && (item.availability.short || item.availability.level === "OUT") ? (
                    <small style={warnColor}>
                      {item.availability.level === "OUT"
                        ? "Kho hiện hết thuốc này. Cân nhắc đổi thuốc tương đương, hoặc đánh dấu mua ngoài nếu người khám tự mua."
                        : "Số lượng kê vượt khả năng cấp của kho. Cân nhắc giảm số lượng, đổi thuốc, hoặc đánh dấu mua ngoài nếu phần thiếu do người khám tự mua."}
                    </small>
                  ) : null}
                  <small>
                    {[item.dosage, item.frequency, item.duration].filter(Boolean).join(" · ") || "Chưa có liều dùng"}
                    {" · "}
                    SL {item.quantity ?? "-"} {item.unit || ""}
                  </small>
                  {item.instruction ? <small>{item.instruction}</small> : null}
                  {item.fulfillmentStatus === "OUT_OF_STOCK" ? (
                    <small style={warnColor}>Kho hết thuốc, người khám mua ngoài{item.fulfillmentNote ? ` · ${item.fulfillmentNote}` : ""}.</small>
                  ) : null}
                  {item.fulfillmentStatus === "OUTSIDE" && item.medicineId ? (
                    <small style={warnColor}>Người khám tự mua{item.fulfillmentNote ? ` · ${item.fulfillmentNote}` : ""}.</small>
                  ) : null}
                  {item.fulfillmentStatus === "OUTSIDE" && !item.medicineId ? (
                    <small style={warnColor}>Thuốc ngoài danh mục kho: người khám tự mua, không tính tiền.</small>
                  ) : null}
                  {editable && item.medicineId && item.fulfillmentStatus === "PENDING" ? (
                    <span style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <DsButton variant="ghost" disabled={busy} onClick={() => void setBuyOutside(item, true)}>
                        Đánh dấu mua ngoài
                      </DsButton>
                    </span>
                  ) : null}
                  {editable && item.medicineId && item.fulfillmentStatus === "OUTSIDE" ? (
                    <span style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <DsButton variant="ghost" disabled={busy} onClick={() => void setBuyOutside(item, false)}>
                        Lấy từ kho
                      </DsButton>
                    </span>
                  ) : null}
                  {item.fulfillmentStatus === "DISPENSED" ? <small style={{ color: "var(--ds-muted)" }}>Đã cấp tại cơ sở.</small> : null}
                  {canResolve && item.fulfillmentStatus === "PENDING" && item.medicineId ? (
                    <span style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <DsButton variant="ghost" disabled={busy} onClick={() => void resolveItem(item, "OUT_OF_STOCK")}>
                        Kho hết thuốc này
                      </DsButton>
                      <DsButton variant="ghost" disabled={busy} onClick={() => void resolveItem(item, "OUTSIDE")}>
                        Người khám tự mua
                      </DsButton>
                    </span>
                  ) : null}
                  {deleteTarget?.id === item.id ? (
                    <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13 }}>Xoá thuốc này khỏi đơn?</span>
                      <DsButton variant="danger" loading={busy} onClick={() => void deleteItem()}>
                        Xoá
                      </DsButton>
                      <DsButton onClick={() => setDeleteTarget(null)}>Giữ lại</DsButton>
                    </div>
                  ) : null}
                </div>
                {editable && deleteTarget?.id !== item.id ? (
                  <span style={{ display: "flex", gap: 4 }}>
                    <DsButton
                      variant="ghost"
                      onClick={() => {
                        setEditingItem(item);
                        setDeleteTarget(null);
                        setItemForm(toItemForm(item));
                        setItemOpen(true);
                      }}
                    >
                      Sửa
                    </DsButton>
                    <DsButton
                      variant="ghost"
                      onClick={() => {
                        setDeleteTarget(item);
                        setEditingItem(null);
                        setItemOpen(false);
                      }}
                    >
                      Xoá
                    </DsButton>
                  </span>
                ) : null}
              </div>
            ))}
            {itemOpen && editable ? (
              <PrescriptionItemForm form={itemForm} setForm={setItemForm} attempted={attempted} editing={Boolean(editingItem)} busy={busy} onSubmit={saveItem} onCancel={resetItemEditor} />
            ) : null}
          </div>
        </div>

        <div className="ds-editor__col">
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Ghi chú đơn</h3>
            </div>
            <div className="ds-card__body">
              <DsTextarea aria-label="Ghi chú đơn" rows={3} value={note} disabled={!editable} onChange={(event) => setNoteDraft(event.target.value)} />
              {editable ? (
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
                  {dirtyNote ? <DsStatusPill tone="warn">Chưa lưu</DsStatusPill> : null}
                  <DsButton disabled={!dirtyNote || busy} onClick={() => setNoteDraft(null)}>
                    Hủy thay đổi
                  </DsButton>
                  <DsButton variant="primary" disabled={!dirtyNote} loading={busy} onClick={() => void saveNote()}>
                    Lưu ghi chú
                  </DsButton>
                </div>
              ) : null}
              <p className="ds-hint" style={{ margin: 0 }}>
                Phát hành đơn sẽ gửi cho người khám và chuyển sang hàng đợi cấp thuốc. Đơn đã phát hành không sửa được.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
