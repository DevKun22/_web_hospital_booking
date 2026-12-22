type Line = { prescriptionCode?: string | null; prescriptionCancelled?: boolean; refundPending?: boolean; refundedAt?: string | null };

// Dòng tiền thuốc thuộc đơn nào và đang ở trạng thái gì.
export function MedicineLineNote({ line }: { line: Line }) {
  if (!line.prescriptionCode) return null;
  const state = line.refundedAt ? "đã hoàn" : line.refundPending ? "chờ hoàn" : "";
  return (
    <div style={{ fontSize: 12, color: line.refundPending ? "var(--ds-bad)" : "var(--ds-muted)" }}>
      Đơn {line.prescriptionCode}
      {line.prescriptionCancelled ? " (đã huỷ)" : ""}
      {state ? ` · ${state}` : ""}
    </div>
  );
}
