"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import {
  DsButton,
  DsEmptyState,
  DsField,
  DsInput,
  DsNotice,
  DsPageHeader,
  DsPane,
  DsPanel,
  DsSplit,
  DsStatusPill,
  DsTabs,
  DsToolbar,
  useActionToast,
  DsLoading,
} from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useOpenFromLink } from "@/lib/use-open-from-link";
import { useAuth } from "@/lib/auth";
import { formatVietnamDateTime } from "@/lib/date";
import { useDebouncedValue } from "@/lib/use-debounced-value";

import { can } from "@/lib/permissions";

type StockMedicine = { id: string; code: string; name: string; unit: string; stockQuantity: number; sellableQuantity?: number; expiredQuantity?: number };

// Tồn cấp được: không tính lô đã hết hạn (máy chủ không cho cấp từ lô hết hạn).
const availableOf = (medicine: StockMedicine) => medicine.sellableQuantity ?? medicine.stockQuantity;

type PrescriptionItem = {
  id: string;
  medicineName: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  quantity: number | null;
  unit: string | null;
  instruction: string | null;
  medicineId: string | null;
  dispensedQuantity: number;
  fulfillmentStatus: "PENDING" | "DISPENSED" | "OUTSIDE" | "OUT_OF_STOCK";
  fulfillmentNote: string | null;
  medicine: StockMedicine | null;
};

type QueuePrescription = {
  id: string;
  prescriptionCode: string;
  note: string | null;
  issuedAt: string | null;
  dispenseStatus: "NOT_DISPENSED" | "DISPENSED";
  dispensedAt: string | null;
  dispenseNote: string | null;
  patient: { fullName: string; phone: string | null };
  doctor: { title: string | null; user: { fullName: string } };
  appointment: {
    bookingCode: string;
    allergies: string | null;
    invoice: { invoiceCode: string; status: "UNPAID" | "PAID" | "CANCELLED" | "REFUNDED"; paymentMethod: string | null } | null;
  };
  dispensedBy: { fullName: string } | null;
  items: PrescriptionItem[];
  /** false khi còn dòng thuốc chưa được thu tiền (kể cả ở hóa đơn bổ sung). */
  medicineCovered?: boolean;
};

type Paged<T> = { items: T[]; pagination: { total: number; totalPages?: number } };

const QUEUE_PAGE_SIZE = 20;

// Tình trạng thanh toán của lịch khám chứa đơn. Máy chủ chỉ cho cấp khi hóa đơn đã thanh toán và mọi dòng sắp cấp đã được thu tiền.
const paymentInfo = ({ medicineCovered, appointment: { invoice } }: Pick<QueuePrescription, "medicineCovered" | "appointment">) => {
  if (medicineCovered === false && invoice?.status === "PAID") return { label: "Chưa thu tiền thuốc", tone: "warn" as const, paid: false };
  if (!invoice) return { label: "Chưa có hóa đơn", tone: "warn" as const, paid: false };
  if (invoice.status === "PAID") return { label: "Đã thanh toán", tone: "good" as const, paid: true };
  if (invoice.status === "UNPAID") return { label: "Chưa thanh toán", tone: "warn" as const, paid: false };
  return { label: invoice.status === "REFUNDED" ? "Đã hoàn tiền" : "Hóa đơn đã hủy", tone: "bad" as const, paid: false };
};

const statusTabs = [
  { id: "NOT_DISPENSED", label: "Chờ cấp" },
  { id: "DISPENSED", label: "Đã cấp" },
];

// Hàng đợi cấp thuốc: chọn một đơn thì mở hộp thoại kiểm tra và cấp.
export default function PharmacyQueuePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canDispense = can(user, "pharmacy.dispense");
  const [status, setStatus] = useState<"NOT_DISPENSED" | "DISPENSED">("NOT_DISPENSED");
  const [search, setSearch] = useState("");
  // Gõ đến đâu lọc đến đó (chờ ngừng gõ một chút rồi mới gọi máy chủ).
  const appliedSearch = useDebouncedValue(search.trim());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");

  const queueQuery = useQuery({
    queryKey: ["dashboard", "pharmacy", "queue", status, appliedSearch, page],
    queryFn: () =>
      apiRequest<Paged<QueuePrescription>>("/dashboard/pharmacy/prescriptions", {
        query: { dispenseStatus: status, q: appliedSearch || undefined, page, limit: QUEUE_PAGE_SIZE },
      }),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  // Máy chủ trả tối đa 100 thuốc mỗi trang; lấy lần lượt các trang để ô chọn thuốc luôn đủ cả kho.
  const medicinesQuery = useQuery({
    queryKey: ["dashboard", "pharmacy", "medicine-options"],
    queryFn: async () => {
      const items: StockMedicine[] = [];
      for (let current = 1; current <= 20; current += 1) {
        const result = await apiRequest<Paged<StockMedicine> & { pagination: { totalPages?: number } }>("/dashboard/pharmacy/medicines", {
          query: { isActive: "true", page: current, limit: 100 },
        });
        items.push(...result.items);
        if (current >= (result.pagination.totalPages ?? 1)) break;
      }
      return { items, pagination: { total: items.length } } as Paged<StockMedicine>;
    },
    staleTime: 15_000,
  });

  const selected = queueQuery.data?.items.find((item) => item.id === selectedId) || null;
  const medicines = medicinesQuery.data?.items || [];

  // Dược sĩ chỉ cấp đúng thuốc bác sĩ đã gắn; cộng dồn số cần cấp theo từng thuốc để cảnh báo cả khi nhiều dòng cùng một thuốc.
  const neededByMedicine = (prescription: QueuePrescription, medicineId: string) =>
    prescription.items
      .filter((other) => other.fulfillmentStatus === "PENDING" && other.medicineId === medicineId)
      .reduce((sum, other) => sum + (other.quantity || 0), 0);

  const stockWarnings = selected
    ? selected.items.flatMap((item) => {
        // Dòng đã được đánh dấu từ lúc kê đơn (kho không đủ thuốc) không còn là việc cần cấp.
        if (item.fulfillmentStatus !== "PENDING") return [];
        const medicineId = item.medicineId;
        if (!medicineId) return [];
        const medicine = medicines.find((entry) => entry.id === medicineId);
        if (!medicine) return [];
        const needed = neededByMedicine(selected, medicineId);
        return needed > availableOf(medicine) ? [`${medicine.name}: cần ${needed}, còn hạn ${availableOf(medicine)}`] : [];
      })
    : [];
  const uniqueWarnings = Array.from(new Set(stockWarnings));

  const dispenseMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/dashboard/pharmacy/prescriptions/${selected!.id}/dispense`, {
        method: "POST",
        body: { confirmed, note: note.trim() || null },
      }),
    onSuccess: async () => {
      setSelectedId(null);
      setConfirmed(false);
      setNote("");
      await queryClient.invalidateQueries({ queryKey: ["dashboard", "pharmacy"] });
    },
  });

  const select = (id: string) => {
    setSelectedId(id);
    setConfirmed(false);
    setNote("");
    dispenseMutation.reset();
  };
  // Từ thông báo: lọc đúng mã đơn rồi chọn đơn đó, kể cả khi đơn không nằm ở trang đầu hàng đợi.
  const [linkError, setLinkError] = useState("");
  useOpenFromLink<QueuePrescription>(
    "/dashboard/pharmacy/prescriptions",
    (item) => {
      setStatus(item.dispenseStatus);
      setSearch(item.prescriptionCode);
      setPage(1);
      select(item.id);
    },
    setLinkError,
  );
  const applySearch = (event: FormEvent) => event.preventDefault();

  // Đơn đã thanh toán (cấp được ngay) lên trước đơn còn chờ thu tiền; trong mỗi nhóm giữ thứ tự phát hành.
  const queue = useMemo(() => {
    const items = [...(queueQuery.data?.items ?? [])];
    return items.sort((left, right) => Number(paymentInfo(right).paid) - Number(paymentInfo(left).paid));
  }, [queueQuery.data]);
  const queuePagination = queueQuery.data?.pagination;
  const queueTotalPages = queuePagination?.totalPages ?? 1;

  // Thông báo thành công tự tắt sau vài giây, giống các trang khác.
  const resetDispense = dispenseMutation.reset;
  useEffect(() => {
    if (!dispenseMutation.isSuccess) return;
    const timeoutId = window.setTimeout(() => resetDispense(), 4500);
    return () => window.clearTimeout(timeoutId);
  }, [dispenseMutation.isSuccess, resetDispense]);
  const errorMessage = dispenseMutation.error instanceof Error ? dispenseMutation.error.message : "";
  useActionToast({ notice: dispenseMutation.isSuccess ? "Đã cấp thuốc và trừ kho" : "", error: errorMessage || linkError });
  const queueError = queueQuery.error ? (queueQuery.error instanceof Error ? queueQuery.error.message : "Không tải được hàng đợi") : "";

  const selectedPayment = selected ? paymentInfo(selected) : null;
  // Không có đường cấp khi chưa thu tiền. Tiền thuốc bổ sung chưa thu (đơn phát hành sau khi đã thanh toán) chỉ lộ ra khi
  // máy chủ từ chối; thông báo của máy chủ được hiện ngay phía trên.
  const hasPendingLine = Boolean(selected?.items.some((item) => item.fulfillmentStatus === "PENDING" && item.medicineId));
  const blockReason = !confirmed
    ? "Tick xác nhận đã kiểm tra đơn trước khi cấp"
    : hasPendingLine && selectedPayment && !selectedPayment.paid
      ? "Chưa thu tiền: cần thanh toán hóa đơn trước khi cấp"
      : uniqueWarnings.length > 0
        ? "Có thuốc không đủ tồn kho"
        : "";

  const list = (
    <DsPanel flush>
      <form onSubmit={applySearch} aria-label="Tìm đơn cần cấp">
        <DsToolbar>
          <div style={{ minWidth: 160, flex: "1 1 200px" }}>
            <DsInput
              aria-label="Tìm đơn"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Gõ mã đơn, tên hoặc SĐT để lọc"
            />
          </div>
        </DsToolbar>
      </form>
      <DsTabs
        label="Trạng thái cấp thuốc"
        items={statusTabs}
        value={status}
        onChange={(id) => {
          setStatus(id as "NOT_DISPENSED" | "DISPENSED");
          setPage(1);
          setSelectedId(null);
        }}
      />
      {queueError ? <DsNotice tone="bad">{queueError}</DsNotice> : null}
      {queueQuery.isLoading ? <DsLoading /> : null}
      {queueQuery.data && queue.length === 0 ? (
        <DsEmptyState
          title={status === "NOT_DISPENSED" ? "Không có đơn chờ cấp" : "Chưa có đơn đã cấp"}
          description="Đơn xuất hiện ở đây sau khi bác sĩ phát hành."
        />
      ) : null}
      <div role="listbox" aria-label="Danh sách đơn thuốc">
        {queue.map((item) => (
          <button key={item.id} type="button" role="option" className="ds-listrow" aria-selected={item.id === selectedId} onClick={() => select(item.id)}>
            <span className="ds-listrow__main">
              <strong>{item.patient.fullName}</strong>
              <small>
                {item.prescriptionCode} · {item.items.length} dòng · {item.issuedAt ? formatVietnamDateTime(item.issuedAt) : "—"}
              </small>
            </span>
            <span style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <DsStatusPill tone={paymentInfo(item).tone}>{paymentInfo(item).label}</DsStatusPill>
              {item.appointment.allergies ? <DsStatusPill tone="warn">Dị ứng</DsStatusPill> : null}
            </span>
          </button>
        ))}
      </div>
      {queueTotalPages > 1 ? (
        <div className="ds-pager">
          <span>
            {queuePagination?.total ?? 0} đơn · trang {page}/{queueTotalPages}
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            <DsButton disabled={page <= 1} onClick={() => setPage((current) => Math.max(current - 1, 1))}>
              Trước
            </DsButton>
            <DsButton disabled={page >= queueTotalPages} onClick={() => setPage((current) => current + 1)}>
              Sau
            </DsButton>
          </span>
        </div>
      ) : null}
    </DsPanel>
  );

  const pane = selected ? (
    <DsPane
      wide
      bodyClassName="ds-pane__body ds-pane__body--flush"
      title={`${selected.prescriptionCode} · ${selected.patient.fullName}`}
      badge={
        <DsStatusPill tone={selected.dispenseStatus === "DISPENSED" ? "good" : "warn"}>
          {selected.dispenseStatus === "DISPENSED" ? "Đã cấp" : "Chờ cấp"}
        </DsStatusPill>
      }
      onClose={() => setSelectedId(null)}
    >
      <div style={{ padding: "12px 16px 0", color: "var(--ds-muted)", fontSize: 13 }}>
        {selected.patient.phone || "-"} · lịch {selected.appointment.bookingCode} · {[selected.doctor.title, selected.doctor.user.fullName].filter(Boolean).join(" ")}
        {selected.note ? ` · ghi chú bác sĩ: ${selected.note}` : ""}
      </div>

      {selected.appointment.allergies ? (
        <div style={{ padding: "12px 16px 0" }}>
          <DsNotice tone="warn">
            <strong>Dị ứng đã khai báo:</strong> {selected.appointment.allergies}
          </DsNotice>
        </div>
      ) : null}

      {selectedPayment ? (
        <div style={{ padding: "12px 16px 0" }}>
          <DsNotice tone={selectedPayment.paid ? "good" : "warn"}>
            <strong>Thanh toán:</strong> {selectedPayment.label}
            {selected.appointment.invoice ? ` · hóa đơn ${selected.appointment.invoice.invoiceCode}` : ""}
          </DsNotice>
        </div>
      ) : null}

      <div className="ds-editor">
        <div className="ds-editor__col">
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Thuốc trong đơn ({selected.items.length})</h3>
            </div>
            {selected.items.map((item) => {
              const medicineId = item.medicineId;
              const medicine = medicineId ? medicines.find((entry) => entry.id === medicineId) : undefined;
              const short = medicine && medicineId ? neededByMedicine(selected, medicineId) > availableOf(medicine) : false;
              return (
                <div key={item.id} className="ds-labrow" style={{ display: "block" }}>
                  <div className="ds-labrow__main">
                    <strong>
                      {item.medicineName}
                      <span style={{ fontWeight: 400, color: "var(--ds-muted)" }}>
                        {" "}
                        · SL {item.quantity ?? "—"} {item.unit || ""}
                      </span>
                    </strong>
                    <small>{[item.dosage, item.frequency, item.duration].filter(Boolean).join(" · ") || "Chưa có liều dùng"}</small>
                    {item.instruction ? <small>{item.instruction}</small> : null}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    {selected.dispenseStatus === "DISPENSED" || item.fulfillmentStatus !== "PENDING" ? (
                      <small style={{ color: "var(--ds-muted)" }}>
                        {item.fulfillmentStatus === "OUT_OF_STOCK"
                          ? `Kho hết thuốc, người khám mua ngoài${item.fulfillmentNote ? ` · ${item.fulfillmentNote}` : ""}`
                          : item.medicine && item.dispensedQuantity > 0
                            ? `Đã cấp ${item.dispensedQuantity} · ${item.medicine.name}`
                            : `Thuốc mua ngoài${item.fulfillmentNote ? ` · ${item.fulfillmentNote}` : ""}`}
                      </small>
                    ) : medicine ? (
                      <small style={{ color: short ? "var(--ds-bad)" : "var(--ds-muted)" }}>
                        Cấp từ kho: {medicine.name} · còn hạn {availableOf(medicine)} {medicine.unit}
                        {medicine.expiredQuantity ? ` (đã loại ${medicine.expiredQuantity} hết hạn)` : ""}
                        {short && medicineId ? ` · không đủ, cần ${neededByMedicine(selected, medicineId)}` : ""}
                      </small>
                    ) : (
                      <small style={{ color: "var(--ds-muted)" }}>Thuốc mua ngoài, người khám tự mua (không trừ kho)</small>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ds-editor__col">
          {selected.dispenseStatus === "DISPENSED" ? (
            <div className="ds-card">
              <div className="ds-card__head">
                <h3>Đã cấp thuốc</h3>
              </div>
              <div className="ds-card__body">
                <p style={{ margin: 0 }}>
                  {selected.dispensedAt ? formatVietnamDateTime(selected.dispensedAt) : "—"}
                  {selected.dispensedBy ? ` · bởi ${selected.dispensedBy.fullName}` : ""}
                </p>
                {selected.dispenseNote ? <p style={{ margin: 0, color: "var(--ds-muted)" }}>{selected.dispenseNote}</p> : null}
              </div>
            </div>
          ) : canDispense ? (
            <div className="ds-card">
              <div className="ds-card__head">
                <h3>Cấp thuốc</h3>
              </div>
              <div className="ds-card__body">
                {uniqueWarnings.length > 0 ? (
                  <DsNotice tone="bad">Không đủ tồn kho: {uniqueWarnings.join("; ")}. Nhập thêm thuốc, hoặc báo bác sĩ đổi thuốc / đánh dấu người khám tự mua trước khi cấp.</DsNotice>
                ) : null}
                <DsField label="Ghi chú cấp thuốc (không bắt buộc)" htmlFor="dispense-note">
                  <DsInput id="dispense-note" value={note} onChange={(event) => setNote(event.target.value)} />
                </DsField>
                <label className="ds-check" style={{ cursor: "pointer" }}>
                  <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} style={{ marginTop: 3 }} />
                  <span>Tôi đã kiểm tra đơn: dị ứng, liều dùng và thuốc cấp đúng với đơn của bác sĩ.</span>
                </label>
                <DsButton variant="primary" disabled={Boolean(blockReason)} loading={dispenseMutation.isPending} onClick={() => dispenseMutation.mutate()}>
                  {dispenseMutation.isPending ? "Đang cấp..." : "Cấp thuốc cho cả đơn"}
                </DsButton>
                {blockReason ? <p className="ds-hint" style={{ margin: 0 }}>{blockReason}.</p> : null}
                <p className="ds-hint" style={{ margin: 0 }}>Kho chỉ bị trừ khi toàn bộ đơn đủ thuốc.</p>
              </div>
            </div>
          ) : (
            <DsNotice tone="info">Tài khoản chỉ được xem hàng đợi, chưa có quyền cấp thuốc.</DsNotice>
          )}
        </div>
      </div>
    </DsPane>
  ) : null;

  return (
    <>
      <DsPageHeader
        title="Cấp thuốc theo đơn"
        description="Kiểm tra đơn đã kê và đã thu tiền, rồi cấp đúng thuốc theo đơn."
        actions={
          <DsButton onClick={() => void queueQuery.refetch()}>
            <RefreshCw aria-hidden="true" className={queueQuery.isFetching ? "animate-spin" : undefined} />
            Làm mới
          </DsButton>
        }
      />
      <DsSplit list={list} pane={pane} />
    </>
  );
}
