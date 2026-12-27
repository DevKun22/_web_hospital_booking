"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { DsButton, DsEditDialog, DsEmptyState, DsField, DsInput, DsLoading, DsNotice, DsPanel, DsSelect, DsStatusPill, DsTextarea, useConfirm } from "@/components/ds";
import { SmartImage } from "@/components/ui/smart-image";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { apiRequest } from "@/lib/api";
import { useDashboardBanners } from "@/lib/dashboard-site-settings-query";
import { publishPublicContentUpdated } from "@/lib/public-content-sync";
import { queryKeys } from "@/lib/query-keys";
import type { DashboardBanner } from "@/lib/types";
import { BannerPreview } from "./banner-preview";
import { bannerPeriod, bannerStatusDisplay, emptyBannerForm, toBannerBody, toBannerForm, type BannerForm } from "./site-model";
import { useImageUpload } from "./site-parts";

// Nhóm "Banner trang chủ": danh sách xếp theo đúng thứ tự chiếu, đổi thứ tự bằng mũi tên; hộp thoại sửa kèm xem trước web và app.
// Trạng thái do máy chủ tính (đang hiện, chưa tới ngày, hết hạn, đang tắt), không suy lại ở đây.

export function BannersTab({
  canWrite,
  canManage,
  onNotice,
  onError,
}: {
  canWrite: boolean;
  canManage: boolean;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ banner: DashboardBanner | null } | null>(null);
  const [form, setForm] = useState<BannerForm>(emptyBannerForm);
  const [busy, setBusy] = useState(false);
  // Lỗi lúc đang mở hộp thoại hiện ngay trong hộp, không nằm khuất ở trang phía sau.
  const [dialogError, setDialogError] = useState("");
  const { uploading, upload } = useImageUpload(() => undefined, setDialogError);
  const query = useDashboardBanners(canManage);
  const banners = query.data?.items ?? [];
  const destinations = query.data?.destinations ?? [];
  const current = editing?.banner ?? null;

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardBanners }),
      queryClient.invalidateQueries({ queryKey: queryKeys.publicBootstrap() }),
    ]);
    publishPublicContentUpdated();
  };

  const close = () => setEditing(null);
  const open = (banner: DashboardBanner | null) => {
    setForm(banner ? toBannerForm(banner) : emptyBannerForm);
    setDialogError("");
    setEditing({ banner });
  };
  const patch = (changes: Partial<BannerForm>) => setForm((value) => ({ ...value, ...changes }));

  const run = async (action: () => Promise<unknown>, done: string, showError: (message: string) => void) => {
    setBusy(true);
    showError("");
    onNotice("");
    try {
      await action();
      close();
      onNotice(done);
      await refresh();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Chưa lưu được banner, vui lòng thử lại");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(
      () => (current ? apiRequest(`/dashboard/banners/${current.id}`, { method: "PATCH", body: toBannerBody(form) }) : apiRequest("/dashboard/banners", { method: "POST", body: toBannerBody(form) })),
      current ? "Đã lưu banner" : "Đã thêm banner",
      setDialogError,
    );
  const toggle = (banner: DashboardBanner) =>
    run(() => apiRequest(`/dashboard/banners/${banner.id}`, { method: "PATCH", body: { isActive: !banner.isActive } }), banner.isActive ? "Đã tắt banner" : "Đã bật banner", setDialogError);
  const remove = async (banner: DashboardBanner) => {
    if (!(await confirm({ title: `Xoá banner “${banner.title}”?`, message: "Không hoàn tác được.", confirmLabel: "Xoá banner", tone: "danger" }))) return;
    await run(() => apiRequest(`/dashboard/banners/${banner.id}`, { method: "DELETE" }), "Đã xoá banner", setDialogError);
  };
  const move = (index: number, step: -1 | 1) => {
    const ids = banners.map((banner) => banner.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    return run(() => apiRequest("/dashboard/banners/order", { method: "PUT", body: { ids } }), "Đã đổi thứ tự banner", onError);
  };

  const destinationLabel = (path: string | null) => destinations.find((item) => item.path === path)?.label;

  return (
    <>
      {query.error ? <DsNotice tone="bad">{query.error instanceof Error ? query.error.message : "Không tải được banner"}</DsNotice> : null}
      <DsPanel title="Banner trang chủ" flush actions={<DsButton variant="primary" onClick={() => open(null)}>Thêm banner</DsButton>}>
        {query.isLoading ? (
          <DsLoading />
        ) : banners.length ? (
          <ul aria-label="Danh sách banner">
            {banners.map((banner, index) => {
              const status = bannerStatusDisplay[banner.status];
              return (
                <li key={banner.id} style={{ display: "flex", alignItems: "center", gap: 4, paddingRight: 8 }}>
                  <button type="button" className="ds-listrow" style={{ flex: 1, minWidth: 0 }} onClick={() => open(banner)}>
                    <SmartImage src={banner.image} alt="" style={{ width: 96, height: 54, objectFit: "cover", borderRadius: 6, flexShrink: 0 }} />
                    <span className="ds-listrow__main">
                      <strong>{banner.title}</strong>
                      <small>{[destinationLabel(banner.linkUrl) ? `Mở: ${destinationLabel(banner.linkUrl)}` : "Không mở trang nào", bannerPeriod(banner)].join(" · ")}</small>
                    </span>
                    <DsStatusPill tone={status.tone}>{status.label}</DsStatusPill>
                  </button>
                  <DsButton variant="ghost" aria-label={`Đưa “${banner.title}” lên trước`} disabled={busy || index === 0} onClick={() => void move(index, -1)}><ArrowUp size={16} aria-hidden="true" /></DsButton>
                  <DsButton variant="ghost" aria-label={`Đưa “${banner.title}” xuống sau`} disabled={busy || index === banners.length - 1} onClick={() => void move(index, 1)}><ArrowDown size={16} aria-hidden="true" /></DsButton>
                </li>
              );
            })}
          </ul>
        ) : (
          <DsEmptyState title="Chưa có banner. Trang chủ đang hiện giờ khám trống gần nhất." />
        )}
        {query.data ? <p className="ds-hint" style={{ padding: "8px 16px 14px", margin: 0 }}>Trang chủ web và app chiếu tối đa {query.data.maxVisible} banner, theo thứ tự trên.</p> : null}
      </DsPanel>

      {editing ? (
        <DsEditDialog size="wide" title={current ? "Sửa banner" : "Thêm banner"} badge={current ? <DsStatusPill tone={bannerStatusDisplay[current.status].tone}>{bannerStatusDisplay[current.status].label}</DsStatusPill> : undefined} onClose={close}>
          {dialogError ? <DsNotice tone="bad">{dialogError}</DsNotice> : null}
          <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))" }}>
            <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
              <DsField label="Tiêu đề" htmlFor="bn-title" hint={`${form.title.length}/60 ký tự`} required>
                <DsInput id="bn-title" maxLength={60} value={form.title} placeholder="Ví dụ: Gói khám sức khỏe" onChange={(event) => patch({ title: event.target.value })} />
              </DsField>
              <DsField label="Mô tả ngắn" htmlFor="bn-subtitle" hint={`${form.subtitle.length}/120 ký tự`}>
                <DsTextarea id="bn-subtitle" rows={2} maxLength={120} value={form.subtitle} onChange={(event) => patch({ subtitle: event.target.value })} />
              </DsField>
              <DsField label="Ảnh, dùng chung cho web và app" htmlFor="bn-image" hint="Chọn ảnh ngang. Ảnh vuông hoặc logo sẽ bị cắt, xem ở phần xem trước." required>
                <input id="bn-image" type="file" disabled={Boolean(uploading)} accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload(event.target.files?.[0], "banners", "banner", (asset) => patch({ image: asset.url, imageAssetId: asset.id }))} />
              </DsField>
              {uploading ? <DsLoading label="Đang tải ảnh lên..." className="ds-loading--inline" /> : null}
              <DsField label="Bấm vào thì mở" htmlFor="bn-link">
                <DsSelect id="bn-link" value={form.linkUrl} onChange={(event) => patch({ linkUrl: event.target.value })}>
                  <option value="">Không mở trang nào</option>
                  {destinations.map((item) => <option key={item.path} value={item.path}>{item.label}</option>)}
                </DsSelect>
              </DsField>
              <div className="ds-grid-fields">
                <DsField label="Hiện từ ngày" htmlFor="bn-start" hint="Để trống: hiện ngay">
                  <VietnamDateInput id="bn-start" className="ds-input" value={form.startAt} max={form.endAt || undefined} onChange={(startAt) => patch({ startAt })} />
                </DsField>
                <DsField label="Đến hết ngày" htmlFor="bn-end" hint="Để trống: hiện mãi">
                  <VietnamDateInput id="bn-end" className="ds-input" value={form.endAt} min={form.startAt || undefined} onChange={(endAt) => patch({ endAt })} />
                </DsField>
              </div>
            </div>
            <BannerPreview title={form.title} subtitle={form.subtitle} image={form.image} action={destinations.find((item) => item.path === form.linkUrl)?.action} />
          </div>
          <div className="ds-form-actions" style={{ marginTop: 16 }}>
            {current && canWrite ? <DsButton variant="ghost" disabled={busy} onClick={() => void remove(current)}>Xoá</DsButton> : null}
            {current ? <DsButton disabled={busy} onClick={() => void toggle(current)}>{current.isActive ? "Tắt banner" : "Bật banner"}</DsButton> : null}
            <DsButton onClick={close}>Đóng</DsButton>
            <DsButton variant="primary" disabled={busy || Boolean(uploading) || !form.title.trim() || !form.image} onClick={() => void save()}>{busy ? "Đang lưu..." : current ? "Lưu" : "Thêm banner"}</DsButton>
          </div>
        </DsEditDialog>
      ) : null}
    </>
  );
}
