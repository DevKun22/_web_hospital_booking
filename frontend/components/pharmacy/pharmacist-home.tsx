"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { DsButton, DsEmptyState, DsNotice, DsPageHeader, DsPanel, DsStatusPill } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { liveQuery } from "@/lib/live-query";
import { can } from "@/lib/permissions";
import { queueTimeText, usePharmacyQueue } from "@/lib/pharmacy-queue";

// Trang chủ của dược sĩ: đơn đang chờ cấp và thuốc sắp hết, mỗi mục bấm vào là tới đúng nơi xử lý.

type LowMedicine = { id: string; code: string; name: string; strength: string | null; unit: string; sellableQuantity: number; minStock: number };

type ExpiryAlert = {
  id: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  status: "EXPIRED" | "EXPIRING" | "OK";
  daysLeft: number;
  medicine: { id: string; code: string; name: string; strength: string | null; unit: string };
};

type ExpiryAlerts = { items: ExpiryAlert[]; summary: { total: number; expired: number } };

type Paged<T> = { items: T[]; pagination: { total: number } };

export function PharmacistHome() {
  const { user } = useAuth();
  const canMedicines = can(user, "pharmacy.view");

  const queue = usePharmacyQueue({ group: "READY", limit: 8 });
  const low = useQuery({
    queryKey: ["dashboard", "pharmacy", "home-low-stock"],
    queryFn: () => apiRequest<Paged<LowMedicine>>("/dashboard/pharmacy/medicines", { query: { isActive: "true", lowStock: "true", limit: 8 } }),
    enabled: canMedicines,
    ...liveQuery,
  });

  const expiry = useQuery({
    queryKey: ["dashboard", "pharmacy", "home-expiry"],
    queryFn: () => apiRequest<ExpiryAlerts>("/dashboard/pharmacy/medicines/expiry-alerts"),
    enabled: canMedicines,
    ...liveQuery,
  });

  const waiting = queue.data?.items ?? [];
  const expiryItems = expiry.data?.items ?? [];
  const expiryTotal = expiry.data?.summary.total ?? 0;
  const readyTotal = queue.data?.counts.READY ?? 0;
  const unpaidTotal = queue.data?.counts.WAITING_PAYMENT ?? 0;
  const lowItems = low.data?.items ?? [];
  const lowTotal = low.data?.pagination.total ?? 0;
  const error = queue.error || low.error || expiry.error;

  return (
    <>
      <DsPageHeader
        title="Việc của tôi"
        description="Đơn cấp được ngay và thuốc trong kho cần chú ý"
        actions={
          <DsButton
            onClick={() => {
              void queue.refetch();
              void low.refetch();
              void expiry.refetch();
            }}
          >
            <RefreshCw aria-hidden="true" className={queue.isFetching || low.isFetching ? "animate-spin" : undefined} />
            Làm mới
          </DsButton>
        }
      />

      <div style={{ display: "grid", gap: 16 }}>
        {error ? <DsNotice tone="bad">{error instanceof Error ? error.message : "Không tải được dữ liệu"}</DsNotice> : null}

        <section aria-label="Cần xử lý" className="ds-attn-grid">
          <Link href="/dashboard/pharmacy" className="ds-attn" data-tone={readyTotal > 0 ? "info" : undefined}>
            <span className="ds-attn__label">Cấp được ngay</span>
            <strong className="ds-attn__value ds-num">{queue.isLoading ? "…" : readyTotal}</strong>
          </Link>
          <Link href="/dashboard/pharmacy?tab=WAITING_PAYMENT" className="ds-attn">
            <span className="ds-attn__label">Chờ thu tiền</span>
            <strong className="ds-attn__value ds-num">{queue.isLoading ? "…" : unpaidTotal}</strong>
          </Link>
          {canMedicines ? (
            <Link href="/dashboard/medicines?tab=low" className={`ds-attn${lowTotal > 0 ? " is-warn" : ""}`}>
              <span className="ds-attn__label">Thuốc sắp hết</span>
              <strong className="ds-attn__value ds-num">{low.isLoading ? "…" : lowTotal}</strong>
            </Link>
          ) : null}
          {canMedicines ? (
            <Link href="/dashboard/medicines?tab=expiring" className={`ds-attn${expiryTotal > 0 ? " is-warn" : ""}`}>
              <span className="ds-attn__label">Lô hết hạn hoặc sắp hết hạn</span>
              <strong className="ds-attn__value ds-num">{expiry.isLoading ? "…" : expiryTotal}</strong>
            </Link>
          ) : null}
        </section>

        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", alignItems: "start" }}>
          <DsPanel
            title="Cấp được ngay"
            flush
            actions={
              <Link href="/dashboard/pharmacy" className="ds-link">
                Mở hàng đợi
              </Link>
            }
          >
            {waiting.length === 0 && !queue.isLoading ? (
              <DsEmptyState title="Không có đơn nào đang chờ cấp" description="Đơn hiện ở đây ngay khi người khám trả tiền thuốc." />
            ) : null}
            {waiting.map((item) => (
              <Link key={item.id} href={`/dashboard/pharmacy?open=${item.id}`} className="ds-todo" style={{ color: "inherit", textDecoration: "none" }}>
                <span className={`ds-todo__dot${item.appointment.allergies ? " is-warn" : ""}`} aria-hidden="true" />
                <div className="ds-todo__text">
                  <strong>{item.appointment.patientName}</strong>
                  <small>
                    {item.items.length} thuốc · {queueTimeText(item)}
                  </small>
                </div>
                {item.appointment.allergies ? <DsStatusPill tone="bad">Dị ứng: {item.appointment.allergies}</DsStatusPill> : null}
              </Link>
            ))}
          </DsPanel>

          {canMedicines ? (
            <DsPanel
              title="Lô sắp hết hạn"
              flush
              actions={
                <Link href="/dashboard/medicines" className="ds-link">
                  Mở kho thuốc
                </Link>
              }
            >
              {expiryItems.length === 0 && !expiry.isLoading ? <DsEmptyState title="Không có lô cần chú ý" description="Chưa có lô hết hạn hoặc sắp hết hạn trong 60 ngày tới." /> : null}
              {expiryItems.slice(0, 8).map((item) => (
                <Link key={item.id} href={`/dashboard/medicines?open=${item.medicine.id}`} className="ds-todo" style={{ color: "inherit", textDecoration: "none" }}>
                  <span className="ds-todo__dot is-warn" aria-hidden="true" />
                  <div className="ds-todo__text">
                    <strong>
                      {item.medicine.name} {item.medicine.strength || ""}
                    </strong>
                    <small>
                      Lô {item.batchNumber} · {item.quantity} {item.medicine.unit} · hạn {item.expiryDate.split("-").reverse().join("/")}
                    </small>
                  </div>
                  <DsStatusPill tone={item.status === "EXPIRED" ? "bad" : "warn"}>
                    {item.status === "EXPIRED" ? `Quá hạn ${-item.daysLeft} ngày` : `Còn ${item.daysLeft} ngày`}
                  </DsStatusPill>
                </Link>
              ))}
            </DsPanel>
          ) : null}

          {canMedicines ? (
            <DsPanel
              title="Thuốc sắp hết"
              flush
              actions={
                <Link href="/dashboard/medicines" className="ds-link">
                  Mở kho thuốc
                </Link>
              }
            >
              {lowItems.length === 0 && !low.isLoading ? <DsEmptyState title="Chưa có thuốc sắp hết" description="Mọi thuốc đều còn trên mức nhắc." /> : null}
              {lowItems.map((item) => (
                <Link key={item.id} href={`/dashboard/medicines?open=${item.id}`} className="ds-todo" style={{ color: "inherit", textDecoration: "none" }}>
                  <span className="ds-todo__dot is-warn" aria-hidden="true" />
                  <div className="ds-todo__text">
                    <strong>
                      {item.name} {item.strength || ""}
                    </strong>
                    <small>
                      {item.code} · báo sắp hết khi còn {item.minStock}
                    </small>
                  </div>
                  <DsStatusPill tone="bad">
                    {item.sellableQuantity} {item.unit}
                  </DsStatusPill>
                </Link>
              ))}
            </DsPanel>
          ) : null}
        </div>
      </div>
    </>
  );
}
