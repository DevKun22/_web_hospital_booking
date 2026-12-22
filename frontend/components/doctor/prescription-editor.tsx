"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsNotice, DsInput, DsStatusPill, DsTextarea, useConfirm, useToast, type ConfirmFn } from "@/components/ds";
import { MedicinePicker, availabilityLabel, availabilityTone, medicineDisplayName } from "@/components/dashboard/medicine-picker";
import { PrintButton, PrintablePrescription } from "@/components/dashboard/printable-documents";
import { apiRequest } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { fetchDashboardPrescription } from "@/lib/dashboard-prescriptions-query";
import { queryKeys } from "@/lib/query-keys";
import { PrescriptionItemRow, buildItemPayload, emptyItemForm, toItemForm, type ItemForm } from "./prescription-item-form";
import type { MedicineOption, Prescription, PrescriptionItem } from "@/lib/types";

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
  onPendingChange,
}: {
  prescription: Prescription;
  canEdit: boolean;
  /** Gọi với đơn mới nhất sau mỗi thay đổi để nơi dùng cập nhật dữ liệu đang hiển thị. */
  onChange: (updated: Prescription) => void;
  /** Nút bổ sung ở thanh thao tác (ví dụ "Mở hồ sơ khám"). */
  extraActions?: React.ReactNode;
  /** true khi còn dòng thuốc hoặc ghi chú chưa lên máy chủ: nơi dùng không được phát hành hay đóng mà bỏ mất. */
  onPendingChange?: (pending: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  // Dòng vừa chọn thuốc nhưng chưa đủ cách dùng, chưa có trên máy chủ.
  const [newRows, setNewRows] = useState<{ key: number; form: ItemForm; availability?: MedicineOption["availability"] }[]>([]);
  const [dirtyRows, setDirtyRows] = useState<Record<string, boolean>>({});
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  // Tiền của đơn này ở hóa đơn chính và hóa đơn bổ sung.
  const billingKey = [...queryKeys.dashboardPrescription(prescription.id), "billing"];
  const billing = useQuery({
    queryKey: billingKey,
    queryFn: () => apiRequest<{ collected: number; unpaid: number; refundPending: number; refunded: number; documents: string[] }>(`/dashboard/prescriptions/${prescription.id}/billing`),
    enabled: prescription.status !== "DRAFT",
  }).data;
  // null: ghi chú chưa sửa (hiện ghi chú đã lưu).
  const [noteDraft, setNoteDraft] = useState<string | null>(null);

  const isDraft = prescription.status === "DRAFT";
  const editable = canEdit && isDraft;
  const note = noteDraft ?? prescription.note ?? "";
  const dirtyNote = noteDraft !== null && noteDraft.trim() !== (prescription.note || "").trim();
  const canResolve = canEdit && prescription.status === "ISSUED" && prescription.dispenseStatus !== "DISPENSED";

  const rowsPending = editable && (newRows.length > 0 || Object.values(dirtyRows).some(Boolean));
  const pending = rowsPending || (editable && dirtyNote);
  useEffect(() => {
    onPendingChange?.(pending);
    return () => onPendingChange?.(false);
  }, [onPendingChange, pending]);
  const markRow = useCallback((key: string, value: boolean) => setDirtyRows((current) => (Boolean(current[key]) === value ? current : { ...current, [key]: value })), []);
  const addRow = (form: ItemForm, availability?: MedicineOption["availability"]) =>
    setNewRows((current) => [...current, { key: (current[current.length - 1]?.key ?? 0) + 1, form, availability }]);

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
      if (successMessage) toast.success(successMessage);
      await refreshLists();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : failMessage);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveItem = (form: ItemForm, existing?: PrescriptionItem) =>
    run(
      () =>
        apiRequest<Prescription>(existing ? `/dashboard/prescriptions/${prescription.id}/items/${existing.id}` : `/dashboard/prescriptions/${prescription.id}/items`, {
          method: existing ? "PATCH" : "POST",
          body: buildItemPayload(form, existing ? existing.sortOrder : prescription.items.length),
        }),
      "",
      "Không lưu được thuốc",
    );

  const deleteItem = async (target: PrescriptionItem) => {
    const agreed = await confirm({ title: `Xóa "${target.medicineName}" khỏi đơn?`, confirmLabel: "Xóa", tone: "danger" });
    if (!agreed) return;
    await run(
      async () => {
        await apiRequest<PrescriptionItem>(`/dashboard/prescriptions/${prescription.id}/items/${target.id}`, { method: "DELETE" });
        return fetchDashboardPrescription(prescription.id);
      },
      "Đã xóa thuốc",
      "Không xóa được thuốc",
    );
  };

  const saveNote = async () => {
    if (!editable) return;
    const ok = await run(
      () => apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}`, { method: "PATCH", body: { note: note.trim() || null } }),
      "",
      "Không cập nhật được đơn thuốc",
    );
    if (ok) setNoteDraft(null);
  };

  const issue = async () => {
    const { proceed, acknowledgeShortage } = await confirmShortage(prescription, confirm);
    if (!proceed) return;
    await run(
      () =>
        apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}/issue`, {
          method: "PATCH",
          body: acknowledgeShortage ? { acknowledgeShortage: true } : undefined,
        }),
      "Đã phát hành đơn",
      "Không phát hành được đơn",
    );
  };

  const cancel = async () => {
    const ok = await run(
      () => apiRequest<Prescription>(`/dashboard/prescriptions/${prescription.id}/cancel`, { method: "PATCH", body: cancelReason.trim() ? { reason: cancelReason.trim() } : undefined }),
      "Đã huỷ đơn thuốc",
      "Không huỷ được đơn thuốc",
    );
    if (ok) setConfirmCancel(false);
  };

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
            disabled={prescription.items.length === 0 || pending}
            loading={busy}
            title={prescription.items.length === 0 ? "Cần thêm ít nhất 1 thuốc" : pending ? "Đang còn dòng thuốc hoặc ghi chú chưa lưu" : undefined}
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
              <span style={{ fontSize: 13 }}>
                {billing?.collected ? `Đã thu ${formatCurrency(billing.collected)} tiền thuốc. Huỷ xong khoản này chuyển sang chờ hoàn.` : "Huỷ đơn này?"}
              </span>
              {billing?.collected ? (
                <DsInput aria-label="Lý do huỷ đơn" placeholder="Lý do huỷ (bắt buộc)" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
              ) : null}
              <DsButton variant="danger" loading={busy} disabled={Boolean(billing?.collected) && !cancelReason.trim()} onClick={() => void cancel()}>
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
      {billing && billing.documents.length > 0 ? (
        <p className="ds-hint" style={{ margin: 0, padding: "0 16px 8px" }}>
          Tiền thuốc ({billing.documents.join(", ")}):{" "}
          {[
            billing.collected ? `đã thu ${formatCurrency(billing.collected)}` : "",
            billing.unpaid ? `chờ thu ${formatCurrency(billing.unpaid)}` : "",
            billing.refundPending ? `chờ hoàn ${formatCurrency(billing.refundPending)}` : "",
            billing.refunded ? `đã hoàn ${formatCurrency(billing.refunded)}` : "",
          ].filter(Boolean).join(" · ") || "không còn khoản nào"}
        </p>
      ) : null}
      {editable && prescription.items.length === 0 ? (
        <div style={{ padding: "0 16px" }}>
          <DsNotice tone="warn">Đơn chưa có thuốc. Thêm ít nhất 1 thuốc để phát hành.</DsNotice>
        </div>
      ) : null}

      <div className="ds-rx">
        {editable ? (
          <>
            <MedicinePicker
              onPick={(option) =>
                addRow({ ...emptyItemForm, medicineId: option.id, medicineName: medicineDisplayName(option), dosing: { ...emptyItemForm.dosing, unit: option.unit || "" } }, option.availability)
              }
              onCustom={(name) => addRow({ ...emptyItemForm, medicineName: name })}
            />
            <h4 className="ds-rx__title">Thuốc trong đơn ({prescription.items.length})</h4>
            {prescription.items.map((item) => (
              <PrescriptionItemRow
                key={item.id}
                saved={toItemForm(item)}
                initial={toItemForm(item)}
                availability={item.availability?.level}
                warning={
                  item.availability?.level === "OUT"
                    ? "Kho hiện hết thuốc này: đổi thuốc hoặc đánh dấu mua ngoài."
                    : item.availability?.short
                      ? "Số lượng vượt khả năng cấp của kho: giảm số lượng, đổi thuốc hoặc đánh dấu mua ngoài."
                      : undefined
                }
                note={item.fulfillmentStatus === "OUTSIDE" && item.fulfillmentNote ? item.fulfillmentNote : undefined}
                onSave={(form) => saveItem(form, item)}
                onRemove={() => void deleteItem(item)}
                onPendingChange={(value) => markRow(item.id, value)}
              />
            ))}
            {newRows.map((row) => (
              <PrescriptionItemRow
                key={`new-${row.key}`}
                initial={row.form}
                availability={row.availability}
                onSave={async (form) => {
                  const ok = await saveItem(form);
                  if (ok) setNewRows((current) => current.filter((other) => other.key !== row.key));
                  return ok;
                }}
                onRemove={() => setNewRows((current) => current.filter((other) => other.key !== row.key))}
                onPendingChange={() => undefined}
              />
            ))}
          </>
        ) : (
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Thuốc trong đơn ({prescription.items.length})</h3>
            </div>
            {prescription.items.length === 0 ? <p style={{ margin: 0, padding: 14, color: "var(--ds-muted)" }}>Chưa có thuốc.</p> : null}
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
                </div>
              </div>
            ))}
          </div>
        )}

        <label className="ds-rx__notewrap">
          <span>Lời dặn cho đơn</span>
          <DsTextarea aria-label="Ghi chú đơn" rows={2} value={note} disabled={!editable} onChange={(event) => setNoteDraft(event.target.value)} onBlur={() => (dirtyNote ? void saveNote() : undefined)} />
        </label>
        {editable ? (
          <p className="ds-hint" style={{ margin: 0 }}>
            Phát hành đơn sẽ gửi cho người khám và chuyển sang hàng đợi cấp thuốc. Đơn đã phát hành không sửa được.
          </p>
        ) : null}
      </div>
    </>
  );
}
