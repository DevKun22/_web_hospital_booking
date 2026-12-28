"use client";

import { WorkTiles } from "@/components/dashboard/work-tiles";
import { useWorkCounts } from "@/lib/use-work-counts";
import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import {
  DsButton,
  DsDataTable,
  DsInput,
  DsNotice,
  DsPageHeader,
  DsPane,
  DsPanel,
  DsSelect,
  DsSplit,
  DsStatusPill,
  DsTabs,
  DsToolbar,
  type DsColumn,
  useActionToast,
} from "@/components/ds";
import { ExportCsvButton } from "@/components/dashboard/export-csv-button";
import {
  PrintButton,
  PrintableInvoice,
} from "@/components/dashboard/printable-documents";
import { apiRequest } from "@/lib/api";
import { useListViewFromLink, useOpenFromLink } from "@/lib/use-open-from-link";
import { useVisitCodeScan } from "@/lib/use-visit-code-scan";
import { useAuth } from "@/lib/auth";
import {
  useDashboardInvoice,
  useDashboardInvoices,
} from "@/lib/dashboard-invoices-query";
import { formatVietnamDate } from "@/lib/date";
import { can } from "@/lib/permissions";
import { formatCurrency } from "@/lib/format";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { showUpdatedItem, useRefreshVisitData } from "@/lib/live-query";
import type {
  Invoice,
} from "@/lib/types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import {
  type InvoiceAction,
  statusTabs,
  paymentOptions,
  statusLabel,
  statusTone,
  paymentLabel,
  doctorName,
  type InvoicePayment,
  openSurplusPayments,
  surplusActionLabel,
  surplusLabel,
} from "./invoice-model";
import { CreateInvoiceDialog } from "./create-invoice-dialog";
import { AdjustInvoiceDialog, CancelInvoiceDialog, PayInvoiceDialog } from "./invoice-action-dialogs";
import { RefundDialog } from "./refund-dialog";
import { SurplusRefundDialog } from "./surplus-refund-dialog";
import { InvoiceDetailCards } from "./invoice-detail-cards";

// Hóa đơn: danh sách bên trái; chọn một hóa đơn (hoặc bấm "Tạo hóa đơn") thì khung bên phải mở cạnh để xem chi tiết,
// áp dụng BHYT, ghi nhận thu, hủy hoặc hoàn tiền.

export default function InvoicesPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState("UNPAID");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [selectedSnapshot, setSelected] = useState<Invoice | null>(null);
  const [initialCode, setInitialCode] = useState("");
  const [actionTarget, setActionTarget] = useState<{
    type: InvoiceAction;
    invoice: Invoice;
  } | null>(null);

  const canUse = can(user, "invoice.view");
  const canRefund = can(user, "invoice.refund");
  const work = useWorkCounts(user);

  // Gõ đến đâu lọc đến đó.
  const term = useDebouncedValue(search.trim());

  const query = useMemo(
    () => ({
      status: status && status !== "REFUND" ? status : undefined,
      refundPending: status === "REFUND" ? true : undefined,
      paymentMethod: paymentMethod || undefined,
      q: term || undefined,
      page,
      limit: 20,
    }),
    [page, paymentMethod, status, term],
  );
  const invoicesQuery = useDashboardInvoices(query);
  const selectedInvoiceQuery = useDashboardInvoice(selectedSnapshot?.id);
  const loading = invoicesQuery.isLoading;
  const invoices = invoicesQuery.data?.items ?? [];
  const pagination = invoicesQuery.data?.pagination ?? {
    page,
    limit: 20,
    total: 0,
    totalPages: 1,
  };
  const selected = selectedInvoiceQuery.data ?? selectedSnapshot;
  const queryError = invoicesQuery.error || selectedInvoiceQuery.error;
  const queryErrorMessage = queryError
    ? queryError instanceof Error
      ? queryError.message
      : "Không tải được dữ liệu hóa đơn"
    : "";
  // Kết quả thao tác hiện thành thông báo nổi ngay chỗ đang làm việc (không nằm ở đầu trang).
  useActionToast({
    notice,
    error,
    clear: () => {
      setNotice("");
      setError("");
    },
  });
  const queryClient = useQueryClient();
  const invalidateInvoices = useRefreshVisitData();

  useEffect(() => {
    if (!notice && !error) return;
    const timeoutId = window.setTimeout(() => {
      setNotice("");
      setError("");
    }, 4500);
    return () => window.clearTimeout(timeoutId);
  }, [error, notice]);

  // Mở từ Lịch hẹn: ?appointment=MÃ LỊCH mở sẵn khung tạo hóa đơn; ?invoiceCode=MÃ lọc sẵn hóa đơn đó.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const appointmentCode =
        params.get("appointment") ||
        params.get("appointmentId") ||
        params.get("bookingCode");
      const initialInvoiceCode = params.get("invoiceCode");

      if (appointmentCode) {
        setCreating(true);
        setSelected(null);
        setInitialCode(appointmentCode.trim().toUpperCase());
      }
      if (initialInvoiceCode) {
        setSearch(initialInvoiceCode.trim().toUpperCase());
        setPage(1);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const resetActionState = () => setActionTarget(null);

  const openDetail = (invoice: Invoice) => {
    setCreating(false);
    setSelected(invoice);
    resetActionState();
  };

  useOpenFromLink<Invoice>("/dashboard/invoices", openDetail, setError);
  useListViewFromLink(({ queue }) => {
    setStatus(queue);
    setPage(1);
  });

  const { input: scanInput, submit: submitScan } = useVisitCodeScan<Invoice>({
    find: async (code) => {
      const found = await apiRequest<{ items: Invoice[] }>("/dashboard/invoices", { query: { q: code, limit: 5 } });
      return found.items.find((item) => item.appointment?.bookingCode?.toUpperCase() === code) ?? null;
    },
    open: openDetail,
    missing: "Lần khám này chưa có hóa đơn, hoặc mã không đúng.",
    clear: () => setSearch(""),
    onError: setError,
  });

  const closePane = () => {
    setSelected(null);
    setCreating(false);
    resetActionState();
  };

  const startCreate = () => {
    setSelected(null);
    resetActionState();
    setInitialCode("");
    setCreating(true);
  };

  const startAction = (type: InvoiceAction, invoice: Invoice) => {
    setCreating(false);
    setSelected(invoice);
    setActionTarget({ type, invoice });
    setError("");
    setNotice("");
  };

  const updateSelectedInvoice = async (invoice: Invoice, message: string) => {
    if (rowRefund) setRowRefund(null);
    // Hoàn khoản thừa mở được từ dòng danh sách hoặc từ khung chi tiết; mở từ dòng thì không bật khung chi tiết.
    else if (!surplusRefund || selected?.id === invoice.id) setSelected(invoice);
    setSurplusRefund(null);
    resetActionState();
    showUpdatedItem(queryClient, queryKeys.dashboardInvoices, invoice);
    setNotice(message);
    await invalidateInvoices();
  };

  // Thu tiền mặt ngay từ dòng danh sách: bấm lần một để chọn, bấm lần hai (trong 4 giây) để xác nhận, tránh thu nhầm.
  // Hoàn tiền mở thẳng từ dòng: chỉ một hộp thoại, không mở kèm khung chi tiết phía sau.
  const [rowRefund, setRowRefund] = useState<Invoice | null>(null);
  const [surplusRefund, setSurplusRefund] = useState<{ invoice: Invoice; payment: InvoicePayment } | null>(null);
  const [quickPayId, setQuickPayId] = useState("");
  const quickPayCash = async (invoice: Invoice) => {
    if (quickPayId !== invoice.id) {
      setQuickPayId(invoice.id);
      window.setTimeout(
        () =>
          setQuickPayId((current) => (current === invoice.id ? "" : current)),
        4000,
      );
      return;
    }
    setQuickPayId("");
    setBusy(true);
    setBusyId(invoice.id);
    setError("");
    setNotice("");
    try {
      const paid = await apiRequest<Invoice>(`/dashboard/invoices/${invoice.id}/pay`, {
        method: "PATCH",
        body: { paymentMethod: "CASH" },
      });
      setNotice(
        `Đã thu ${formatCurrency(invoice.finalAmount)} tiền mặt · ${invoice.invoiceCode}`,
      );
      showUpdatedItem(queryClient, queryKeys.dashboardInvoices, paid);
      await invalidateInvoices();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thanh toán được hóa đơn",
      );
    } finally {
      setBusy(false);
      setBusyId("");
    }
  };

  if (!canUse) {
    return (
      <>
        <DsPageHeader
          title="Hóa đơn"
          description="Phân hệ hóa đơn chỉ dành cho tài khoản được cấp quyền xem hóa đơn"
        />
        <DsNotice tone="info">
          Tài khoản của bạn chưa được cấp quyền xem hóa đơn.
        </DsNotice>
      </>
    );
  }

  const columns: DsColumn<Invoice>[] = [
    {
      key: "invoice",
      header: "Hóa đơn",
      cell: (row) => (
        <div>
          <strong className="ds-mono">{row.invoiceCode}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
            {row.appointment.bookingCode}
          </div>
        </div>
      ),
    },
    {
      key: "patient",
      header: "Người khám",
      cell: (row) => (
        <div>
          <strong>{row.patient.fullName}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
            {row.patient.phone || "-"}
          </div>
        </div>
      ),
    },
    {
      key: "date",
      header: "Ngày khám",
      cell: (row) => (
        <div>
          {formatVietnamDate(row.appointment.appointmentDate)}
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
            {row.appointment.startTime}
          </div>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Số tiền",
      align: "num",
      cell: (row) => (
        <div>
          <strong>{formatCurrency(row.finalAmount)}</strong>
          {row.bhytDiscount > 0 ? (
            <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
              BHYT -{formatCurrency(row.bhytDiscount)}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <div>
          <DsStatusPill tone={statusTone[row.status]}>
            {statusLabel[row.status]}
          </DsStatusPill>
          {row.status === "PAID" && row.amountDue ? (
            <div style={{ color: "var(--ds-warn)", fontSize: 12 }}>Còn thu bổ sung {formatCurrency(row.amountDue)}</div>
          ) : null}
          {row.refundPendingAmount ? (
            <div style={{ color: "var(--ds-bad)", fontSize: 12 }}>Chờ hoàn {formatCurrency(row.refundPendingAmount)}</div>
          ) : null}
          {row.refundInProgress ? (
            <div style={{ color: "var(--ds-bad)", fontSize: 12 }}>Chờ VNPay hoàn {formatCurrency(row.refundInProgress.amount)}</div>
          ) : null}
          {openSurplusPayments(row).map((payment) => (
            <div key={payment.id} style={{ color: "var(--ds-bad)", fontSize: 12 }}>{surplusLabel(payment)?.text} {formatCurrency(payment.amount)}</div>
          ))}
          {row.paymentMethod ? (
            <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>
              {paymentLabel[row.paymentMethod] || row.paymentMethod}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "action",
      header: "Bước tiếp",
      align: "num",
      cell: (row) =>
        row.status === "UNPAID" ? (
          <DsButton
            variant={quickPayId === row.id ? "primary" : "default"}
            disabled={busy}
            loading={busy && busyId === row.id}
            onClick={(event) => {
              event.stopPropagation();
              void quickPayCash(row);
            }}
          >
            {quickPayId === row.id
              ? `Xác nhận thu ${formatCurrency(row.finalAmount)}`
              : "Thu tiền mặt"}
          </DsButton>
        ) : canRefund && row.status === "PAID" && (row.refundPendingAmount || row.refundInProgress) ? (
          <DsButton
            disabled={busy}
            onClick={(event) => {
              event.stopPropagation();
              setNotice("");
              setRowRefund(row);
            }}
          >
            {row.refundInProgress ? "Ghi kết quả hoàn" : "Hoàn tiền"}
          </DsButton>
        ) : canRefund && openSurplusPayments(row).length ? (
          <DsButton
            disabled={busy}
            onClick={(event) => {
              event.stopPropagation();
              setNotice("");
              setSurplusRefund({ invoice: row, payment: openSurplusPayments(row)[0] });
            }}
          >
            {surplusActionLabel(openSurplusPayments(row)[0])}
          </DsButton>
        ) : null,
    },
  ];

  const list = (
    <DsPanel flush>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submitScan(search);
        }}
        aria-label="Lọc hóa đơn"
      >
        <DsToolbar>
          <div style={{ minWidth: 180, flex: "1 1 220px" }}>
            <DsInput
              ref={scanInput}
              aria-label="Tìm hóa đơn"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Quét mã khám, hoặc gõ mã hóa đơn, SĐT, tên"
            />
          </div>
          <div style={{ minWidth: 150, flex: "0 1 190px" }}>
            <DsSelect
              aria-label="Lọc theo phương thức thanh toán"
              value={paymentMethod}
              onChange={(event) => {
                setPaymentMethod(event.target.value);
                setPage(1);
              }}
            >
              {paymentOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </DsSelect>
          </div>
        </DsToolbar>
      </form>
      <DsTabs
        label="Lọc hóa đơn theo trạng thái"
        items={statusTabs}
        value={status}
        onChange={(id) => {
          setStatus(id);
          setPage(1);
        }}
      />
      <DsDataTable
        caption="Danh sách hóa đơn"
        columns={columns}
        rows={invoices}
        rowKey={(row) => row.id}
        loading={loading}
        emptyTitle={
          status === "UNPAID"
            ? "Không có hóa đơn nào đang chờ thu"
            : "Chưa có hóa đơn phù hợp"
        }
        emptyDescription={
          status === "UNPAID"
            ? "Hóa đơn tự tạo khi bác sĩ hoàn thành khám và hiện ở đây cho đến khi được thu."
            : "Đổi bộ lọc để xem hóa đơn khác."
        }
        onRowClick={openDetail}
        rowTone={(row) => (row.refundPendingAmount || row.refundInProgress || openSurplusPayments(row).length ? "bad" : row.amountDue ? "warn" : statusTone[row.status])}
      />
      <div className="ds-pager">
        <span>
          {pagination.total} hóa đơn · trang {pagination.page}/
          {pagination.totalPages || 1}
        </span>
        <span style={{ display: "flex", gap: 8 }}>
          <DsButton
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(current - 1, 1))}
          >
            Trước
          </DsButton>
          <DsButton
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Sau
          </DsButton>
        </span>
      </div>
    </DsPanel>
  );

  const activeAction =
    selected && actionTarget?.invoice.id === selected.id ? actionTarget : null;

  const actionProps = { onClose: resetActionState, onDone: updateSelectedInvoice, onError: setError };

  const detailPane = selected ? (
    <DsPane
      wide
      bodyClassName="ds-pane__body ds-pane__body--flush"
      title={`${selected.invoiceCode} · ${selected.patient.fullName}`}
      badge={
        <DsStatusPill tone={statusTone[selected.status]}>
          {statusLabel[selected.status]}
        </DsStatusPill>
      }
      onClose={closePane}
    >
      <div
        style={{
          padding: "12px 16px 0",
          color: "var(--ds-muted)",
          fontSize: 13,
        }}
      >
        {selected.barcode} · {selected.patient.phone || "-"} ·{" "}
        {selected.appointment.bookingCode} ·{" "}
        {formatVietnamDate(selected.appointment.appointmentDate)}{" "}
        {selected.appointment.startTime} - {selected.appointment.endTime} ·{" "}
        {doctorName(selected)} · {selected.appointment.department.name} ·{" "}
        {selected.appointment.package?.name || "Khám bác sĩ"}
      </div>

      <div
        className="ds-savebar"
        style={{ borderTop: 0, position: "static", paddingTop: 12 }}
      >
        {selected.status === "UNPAID" ? (
          <>
            <DsButton
              variant="primary"
              loading={busy}
              onClick={() => startAction("pay", selected)}
            >
              Ghi nhận thu tại quầy
            </DsButton>
            <DsButton
              loading={busy}
              onClick={() => startAction("adjust", selected)}
            >
              Chỉnh giảm BHYT
            </DsButton>
          </>
        ) : null}
        {selected.status === "CANCELLED" ? (
          <DsButton
            loading={busy}
            onClick={() => startAction("adjust", selected)}
          >
            Chỉnh và mở lại
          </DsButton>
        ) : null}
        {canRefund && selected.status === "PAID" ? (
          <DsButton
            loading={busy}
            onClick={() => startAction("refund", selected)}
          >
            {selected.refundInProgress ? "Ghi kết quả hoàn" : "Hoàn tiền"}
          </DsButton>
        ) : null}
        <PrintButton label="In hóa đơn" />
        <PrintableInvoice invoice={selected} />
        <span style={{ flex: 1 }} />
        {selected.status === "UNPAID" ? (
          <DsButton
            variant="ghost"
            loading={busy}
            onClick={() => startAction("cancel", selected)}
          >
            Hủy hóa đơn
          </DsButton>
        ) : null}
      </div>

      {activeAction?.type === "pay" ? <PayInvoiceDialog invoice={selected} {...actionProps} /> : null}
      {activeAction?.type === "cancel" ? <CancelInvoiceDialog invoice={selected} {...actionProps} /> : null}
      {activeAction?.type === "adjust" ? <AdjustInvoiceDialog invoice={selected} {...actionProps} /> : null}
      {activeAction?.type === "refund" ? <RefundDialog invoice={selected} canCollect={can(user, "invoice.collect")} {...actionProps} /> : null}

      <InvoiceDetailCards invoice={selected} canCollect={can(user, "invoice.collect")} onChanged={invalidateInvoices} onRefundSurplus={canRefund ? (payment) => setSurplusRefund({ invoice: selected, payment }) : undefined} />
    </DsPane>
  ) : null;

  return (
    <>
      <DsPageHeader
        title="Hóa đơn"
        description="Tạo hóa đơn từ lịch hẹn hoàn thành, áp dụng BHYT và kiểm soát thanh toán, hủy hoặc hoàn tiền"
        actions={
          <>
            <ExportCsvButton
              ds
              path="/dashboard/invoices/export"
              fallbackName="hoa-don.csv"
              params={{ status: status || undefined }}
            />
            <DsButton variant="primary" onClick={startCreate}>
              <Plus aria-hidden="true" />
              Tạo hóa đơn
            </DsButton>
          </>
        }
      />
      <div style={{ display: "grid", gap: 12, marginBottom: 16 }}></div>
      {queryErrorMessage ? (
        <DsNotice tone="bad">{queryErrorMessage}</DsNotice>
      ) : null}
      <WorkTiles
        label="Việc cần làm"
        value={status}
        onSelect={(id) => {
          if (id === "CREATE") return startCreate();
          setStatus(id);
          setPage(1);
        }}
        tiles={[
          { id: "CREATE", label: "Chờ lập hóa đơn", count: work.pendingInvoice, tone: "warn" },
          { id: "UNPAID", label: "Chưa thanh toán", count: work.unpaid, tone: "warn" },
          { id: "REFUND", label: "Chờ hoàn tiền", count: work.refundPending, tone: "bad" },
          { id: "PAID", label: "Đã thanh toán", count: work.paid, tone: "good" },
        ]}
      />
      <DsSplit list={list} pane={detailPane} />
      {rowRefund ? <RefundDialog key={rowRefund.id} invoice={rowRefund} canCollect={can(user, "invoice.collect")} {...actionProps} onClose={() => setRowRefund(null)} /> : null}
      {surplusRefund ? <SurplusRefundDialog key={surplusRefund.payment.id} {...surplusRefund} onClose={() => setSurplusRefund(null)} onDone={updateSelectedInvoice} /> : null}
      {creating ? (
        <CreateInvoiceDialog
          initialCode={initialCode}
          canUse={canUse}
          onClose={closePane}
          onIssued={(invoice, message) => {
            setCreating(false);
            setSelected(invoice);
            setNotice(message);
          }}
          onShowInvoiceCode={(code) => {
            setCreating(false);
            setSearch(code);
            setPage(1);
          }}
          invalidate={invalidateInvoices}
          onError={setError}
        />
      ) : null}
    </>
  );
}
