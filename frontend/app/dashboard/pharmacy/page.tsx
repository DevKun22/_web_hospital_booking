"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { DsButton, DsEmptyState, DsInput, DsLoading, DsNotice, DsPageHeader, DsPanel, DsStatusPill, DsTabs, DsToolbar } from "@/components/ds";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/api";
import { can } from "@/lib/permissions";
import { paymentState, queueGroupLabel, queueGroups, queueTimeText, usePharmacyQueue, type QueueGroup, type QueuePage, type QueuePrescription } from "@/lib/pharmacy-queue";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useOpenFromLink } from "@/lib/use-open-from-link";
import { useVisitCodeScan } from "@/lib/use-visit-code-scan";
import { useTabParam } from "@/lib/use-tab-param";
import { DispenseDialog } from "./dispense-dialog";

const emptyText: Record<QueueGroup, { title: string; description: string }> = {
  READY: { title: "Không có đơn nào đang chờ cấp", description: "Đơn hiện ở đây ngay khi người khám trả tiền thuốc." },
  WAITING_PAYMENT: { title: "Không có đơn chờ thu tiền", description: "Đơn vừa kê mà chưa trả tiền thuốc sẽ hiện ở đây." },
  STALE: { title: "Không có đơn bị bỏ quên", description: "Đơn đã trả tiền quá 7 ngày mà chưa đến lấy sẽ hiện ở đây." },
  DISPENSED: { title: "Chưa cấp đơn nào", description: "Đơn đã cấp được giữ lại để đối chiếu." },
};

export default function PharmacyQueuePage() {
  const { user } = useAuth();
  const [group, setGroup] = useTabParam(queueGroups, "READY");
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState("");
  useOpenFromLink<QueuePrescription>(
    "/dashboard/pharmacy/prescriptions",
    (item) => {
      if (item.group !== "CLOSED") setGroup(item.group);
      setSelectedId(item.id);
    },
    setLinkError,
  );

  const { input: scanInput, submit: submitScan } = useVisitCodeScan<QueuePrescription>({
    // Một lần khám có thể có nhiều đơn: ưu tiên đơn cấp được ngay, rồi đơn để lâu, đơn chờ thu tiền, cuối cùng là đơn đã cấp.
    find: async (code) => {
      for (const key of ["READY", "STALE", "WAITING_PAYMENT", "DISPENSED"] as const) {
        const found = await apiRequest<QueuePage>("/dashboard/pharmacy/prescriptions", { query: { group: key, q: code, limit: 5 } });
        const item = found.items.find((entry) => entry.appointment.bookingCode.toUpperCase() === code);
        if (item) return item;
        if (!Object.values(found.counts).some((count) => count > 0)) return null;
      }
      return null;
    },
    open: (item) => {
      if (item.group !== "CLOSED") setGroup(item.group);
      setPage(1);
      setSelectedId(item.id);
    },
    missing: "Lần khám này chưa có đơn thuốc, hoặc mã không đúng.",
    clear: () => setSearch(""),
    onError: setLinkError,
  });

  const queue = usePharmacyQueue({ group, q, page });
  const { items = [], counts, pagination } = queue.data ?? {};
  const totalPages = pagination?.totalPages ?? 1;
  const openGroup = (next: QueueGroup) => {
    setGroup(next);
    setPage(1);
  };
  // Tìm không thấy ở tab này nhưng có ở tab khác: chỉ thẳng chỗ, vì người đến quầy chỉ biết tên mình.
  const elsewhere = q && counts && !items.length ? queueGroups.filter((key) => key !== group && counts[key] > 0) : [];
  const error = linkError || (queue.error ? (queue.error instanceof Error ? queue.error.message : "Không tải được hàng đợi") : "");

  return (
    <>
      <DsPageHeader
        title="Cấp thuốc"
        description="Đơn vừa trả tiền nằm trên đầu. Chọn một đơn để đối chiếu và cấp."
        actions={
          <DsButton onClick={() => void queue.refetch()}>
            <RefreshCw aria-hidden="true" className={queue.isFetching ? "animate-spin" : undefined} />
            Làm mới
          </DsButton>
        }
      />
      <DsPanel flush>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitScan(search);
          }}
          aria-label="Tìm đơn thuốc"
        >
        <DsToolbar>
          <div style={{ minWidth: 160, flex: "1 1 200px" }}>
            <DsInput
              ref={scanInput}
              aria-label="Tìm đơn"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Quét mã khám, hoặc gõ tên, SĐT, mã đơn"
            />
          </div>
        </DsToolbar>
        </form>
        <DsTabs
          label="Nhóm đơn thuốc"
          items={queueGroups.map((key) => ({ id: key, label: queueGroupLabel[key], count: counts?.[key] }))}
          value={group}
          onChange={(id) => openGroup(id as QueueGroup)}
        />
        {error ? <DsNotice tone="bad">{error}</DsNotice> : null}
        {queue.isLoading ? <DsLoading /> : null}
        {queue.data && !items.length ? (
          elsewhere.length ? (
            <div style={{ padding: 18, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span>Không có trong &quot;{queueGroupLabel[group]}&quot;. Tìm thấy ở:</span>
              {elsewhere.map((key) => (
                <DsButton key={key} onClick={() => openGroup(key)}>
                  {queueGroupLabel[key]} ({counts?.[key]})
                </DsButton>
              ))}
            </div>
          ) : (
            <DsEmptyState title={q ? "Không tìm thấy đơn nào" : emptyText[group].title} description={q ? "Thử tên, số điện thoại hoặc mã khác." : emptyText[group].description} />
          )
        ) : null}
        <div role="list" aria-label="Danh sách đơn thuốc">
          {items.map((item) => (
            <div key={item.id} role="listitem">
              <button type="button" className="ds-listrow" style={{ flexWrap: "wrap" }} onClick={() => setSelectedId(item.id)}>
                <span className="ds-listrow__main" style={{ flexBasis: 200 }}>
                  <strong>{item.appointment.patientName}</strong>
                  <small style={{ whiteSpace: "normal" }}>
                    {item.items.length} thuốc · {queueTimeText(item)}
                  </small>
                </span>
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {item.appointment.allergies ? <DsStatusPill tone="bad">Dị ứng: {item.appointment.allergies}</DsStatusPill> : null}
                  {item.stockIssueCount > 0 ? <DsStatusPill tone="warn">Thiếu {item.stockIssueCount} thuốc</DsStatusPill> : null}
                  {group !== "DISPENSED" ? <DsStatusPill tone={paymentState(item).tone}>{paymentState(item).label}</DsStatusPill> : null}
                </span>
              </button>
            </div>
          ))}
        </div>
        {totalPages > 1 ? (
          <div className="ds-pager">
            <span>
              {pagination?.total ?? 0} đơn · trang {page}/{totalPages}
            </span>
            <span style={{ display: "flex", gap: 8 }}>
              <DsButton disabled={page <= 1} onClick={() => setPage((current) => Math.max(current - 1, 1))}>
                Trước
              </DsButton>
              <DsButton disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>
                Sau
              </DsButton>
            </span>
          </div>
        ) : null}
      </DsPanel>
      {selectedId ? <DispenseDialog key={selectedId} id={selectedId} canDispense={can(user, "pharmacy.dispense")} onClose={() => setSelectedId(null)} onOpen={setSelectedId} /> : null}
    </>
  );
}
