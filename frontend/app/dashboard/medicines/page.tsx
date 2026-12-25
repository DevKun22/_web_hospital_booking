"use client";

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Plus, RefreshCw } from "lucide-react";
import { ExportCsvButton } from "@/components/dashboard/export-csv-button";
import { ImportCsvDialog } from "@/components/dashboard/import-csv-dialog";
import { DsButton, DsDataTable, DsDialog, DsInput, DsMenu, DsMenuItem, DsNotice, DsPageHeader, DsPanel, DsStatusPill, DsTabs, DsToolbar, type DsColumn } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { liveQuery } from "@/lib/live-query";
import { can } from "@/lib/permissions";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useOpenFromLink } from "@/lib/use-open-from-link";
import { useTabParam } from "@/lib/use-tab-param";
import { MedicineDetail } from "./medicine-detail";
import { isLow, isoToDate, medicineLabel, type Medicine } from "./medicine-model";
import { CreateMedicineDialog, ReceiveDialog } from "./stock-dialogs";

type MedicinePage = { items: Medicine[]; summary: { low: number; expiring: number }; pagination: { total: number; totalPages: number } };

const PAGE_SIZE = 30;
const tabs = ["all", "low", "expiring"] as const;
type Tab = (typeof tabs)[number];

// Tệp mẫu cho nhập CSV: đúng tiêu đề cột mà máy chủ yêu cầu.
const CATALOG_TEMPLATE =
  "Mã thuốc,Tên thuốc,Đơn vị,Hoạt chất,Hàm lượng,Dạng bào chế,Mức tối thiểu,Đơn giá,Ghi chú\r\nPARA500,Paracetamol 500mg,viên,Paracetamol,500mg,Viên nén,100,1500,\r\n";
const RECEIPT_TEMPLATE = "Mã thuốc,Số lượng,Số lô,Hạn dùng,Lý do\r\nPARA500,200,PA2611A,31/12/2027,Phiếu nhập 01\r\n";

// Kho thuốc: một nút Nhập thuốc cho mọi lần nhập; chọn một thuốc để xem lô, sổ kho và kiểm kê.
export default function MedicinesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canCatalog = can(user, "pharmacy.catalog");
  const canReceive = can(user, "pharmacy.receive");
  const [tab, setTab] = useTabParam(tabs, "all");
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Mỗi lần nhập là một hộp mới (đổi `turn`), nên sang thuốc khác thì các ô trống lại.
  const [receipt, setReceipt] = useState<{ medicine?: Medicine; turn: number } | null>(null);
  const openReceipt = (medicine?: Medicine) => setReceipt((current) => ({ medicine, turn: (current?.turn ?? 0) + 1 }));
  const [csv, setCsv] = useState<"export" | "receipts" | "catalog" | null>(null);
  const [creating, setCreating] = useState(false);
  const [linkError, setLinkError] = useState("");
  useOpenFromLink<Medicine>("/dashboard/pharmacy/medicines", (item) => setSelectedId(item.id), setLinkError);

  const listQuery = useQuery({
    queryKey: ["dashboard", "pharmacy", "medicines", q, tab, page],
    queryFn: () =>
      apiRequest<MedicinePage>("/dashboard/pharmacy/medicines", {
        query: { q: q || undefined, lowStock: tab === "low" ? "true" : undefined, expiring: tab === "expiring" ? "true" : undefined, page, limit: PAGE_SIZE },
      }),
    ...liveQuery,
    placeholderData: keepPreviousData,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dashboard", "pharmacy"] });
  const { items = [], summary, pagination } = listQuery.data ?? {};
  const totalPages = pagination?.totalPages ?? 1;
  const error = linkError || (listQuery.error ? (listQuery.error instanceof Error ? listQuery.error.message : "Không tải được kho thuốc") : "");

  const columns: DsColumn<Medicine>[] = [
    {
      key: "name",
      header: "Thuốc",
      cell: (item) => (
        <div>
          <strong>{medicineLabel(item)}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{[item.code, item.dosageForm, item.isActive ? "" : "ngừng dùng"].filter(Boolean).join(" · ")}</div>
        </div>
      ),
    },
    {
      key: "stock",
      header: "Cấp được",
      align: "num",
      cell: (item) => (
        <div>
          <strong>
            {item.sellableQuantity} {item.unit}
          </strong>
          <div style={{ fontSize: 12, color: "var(--ds-muted)" }}>tối thiểu {item.minStock}</div>
        </div>
      ),
    },
    {
      key: "state",
      header: "Cần chú ý",
      cell: (item) => (
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {item.isActive && isLow(item) ? <DsStatusPill tone="warn">Sắp hết</DsStatusPill> : null}
          {item.expiredQuantity > 0 ? (
            <DsStatusPill tone="bad">
              {item.expiredQuantity} {item.unit} hết hạn
            </DsStatusPill>
          ) : null}
          {item.nearestExpiry ? <span style={{ fontSize: 12, color: "var(--ds-muted)" }}>Hạn gần nhất {isoToDate(item.nearestExpiry)}</span> : null}
        </span>
      ),
    },
    ...(canReceive
      ? [
          {
            key: "receive",
            header: "Thao tác",
            cell: (item: Medicine) => (
              // Nút nằm trong dòng bấm được: chặn để bấm nút không mở luôn chi tiết.
              <span onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                <DsButton onClick={() => openReceipt(item)}>Nhập thêm</DsButton>
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <DsPageHeader
        title="Kho thuốc"
        description="Tồn chỉ thay đổi qua phiếu nhập, cấp thuốc theo đơn hoặc kiểm kê có lý do."
        actions={
          <>
            <DsMenu
              trigger={
                <DsButton>
                  <FileSpreadsheet aria-hidden="true" />
                  Tệp CSV
                </DsButton>
              }
            >
              <DsMenuItem onSelect={() => setCsv("export")}>Xuất tồn kho, sổ kho</DsMenuItem>
              {canReceive ? <DsMenuItem onSelect={() => setCsv("receipts")}>Nhập kho nhiều thuốc từ tệp</DsMenuItem> : null}
              {canCatalog ? <DsMenuItem onSelect={() => setCsv("catalog")}>Nhập danh mục từ tệp</DsMenuItem> : null}
            </DsMenu>
            <DsButton onClick={() => void listQuery.refetch()}>
              <RefreshCw aria-hidden="true" className={listQuery.isFetching ? "animate-spin" : undefined} />
              Làm mới
            </DsButton>
          </>
        }
      />
      <DsPanel flush>
        <DsToolbar>
          <div style={{ minWidth: 160, flex: "1 1 200px" }}>
            <DsInput
              aria-label="Tìm thuốc"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Tên, mã hoặc hoạt chất"
            />
          </div>
          {canReceive ? (
            <DsButton variant="primary" onClick={() => openReceipt()}>
              <Plus aria-hidden="true" />
              Nhập thuốc
            </DsButton>
          ) : canCatalog ? (
            <DsButton variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              Tạo thuốc
            </DsButton>
          ) : null}
        </DsToolbar>
        <DsTabs
          label="Lọc theo tồn kho"
          items={[
            { id: "all", label: "Tất cả" },
            { id: "low", label: "Sắp hết", count: summary?.low },
            { id: "expiring", label: "Sắp hết hạn", count: summary?.expiring },
          ]}
          value={tab}
          onChange={(id) => {
            setTab(id as Tab);
            setPage(1);
          }}
        />
        {error ? <DsNotice tone="bad">{error}</DsNotice> : null}
        <DsDataTable
          caption="Danh sách thuốc"
          columns={columns}
          rows={items}
          rowKey={(item) => item.id}
          loading={listQuery.isLoading}
          emptyTitle={q ? "Không tìm thấy thuốc nào" : tab === "low" ? "Không có thuốc sắp hết" : tab === "expiring" ? "Không có lô sắp hết hạn trong 60 ngày tới" : "Chưa có thuốc"}
          emptyDescription={q || tab !== "all" ? "" : "Bấm Nhập thuốc để tạo thuốc đầu tiên và nhập kho."}
          onRowClick={(item) => setSelectedId(item.id)}
        />
        {totalPages > 1 ? (
          <div className="ds-pager">
            <span>
              {pagination?.total ?? 0} thuốc · trang {page}/{totalPages}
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
      {selectedId ? <MedicineDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(null)} /> : null}
      {receipt ? <ReceiveDialog key={receipt.turn} medicine={receipt.medicine} canCreate={canCatalog} onNext={() => openReceipt()} onClose={() => setReceipt(null)} /> : null}
      {creating ? <CreateMedicineDialog onClose={() => setCreating(false)} /> : null}
      {csv === "export" ? (
        <DsDialog open size="md" title="Xuất tệp CSV" onOpenChange={(open) => (open ? undefined : setCsv(null))}>
          <div style={{ display: "grid", gap: 16 }}>
            <ExportCsvButton ds path="/dashboard/pharmacy/medicines/export" fallbackName="ton-kho-thuoc.csv" ranged={false} label="Xuất tồn kho" />
            <ExportCsvButton ds path="/dashboard/pharmacy/movements/export" fallbackName="so-kho-thuoc.csv" label="Xuất sổ kho" />
          </div>
        </DsDialog>
      ) : null}
      {csv === "catalog" ? (
        <ImportCsvDialog
          path="/dashboard/pharmacy/import/catalog"
          title="Nhập danh mục từ CSV"
          templateName="mau-danh-muc-thuoc.csv"
          templateCsv={CATALOG_TEMPLATE}
          hint="Thêm thuốc mới hoặc cập nhật thuốc đã có theo Mã thuốc (ô trống = giữ nguyên). Không thay đổi tồn kho. Tối đa 500 dòng, có dòng lỗi thì không nhập gì."
          onDone={() => void refresh()}
          onClose={() => setCsv(null)}
        />
      ) : null}
      {csv === "receipts" ? (
        <ImportCsvDialog
          path="/dashboard/pharmacy/import/receipts"
          title="Nhập kho từ CSV"
          templateName="mau-nhap-kho.csv"
          templateCsv={RECEIPT_TEMPLATE}
          hint="Mỗi dòng là một phiếu nhập cho một thuốc đã có trong danh mục, ghi vào sổ kho như nhập tay. Cột Số lô và Hạn dùng (dd/mm/yyyy) là tuỳ chọn nhưng phải khai cùng nhau; một thuốc có thể có nhiều lô, mỗi lô một dòng. Tối đa 500 dòng."
          onDone={() => void refresh()}
          onClose={() => setCsv(null)}
        />
      ) : null}
    </>
  );
}
