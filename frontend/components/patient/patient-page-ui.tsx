import type { ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

export function PatientPageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--public-muted)]">{description}</p> : null}
      </div>
      {action}
    </header>
  );
}

// Khung chờ theo hình dạng nội dung sắp hiện, tránh màn hình trắng và giật bố cục.
export function PatientPageLoading({ label = "Đang tải dữ liệu..." }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" className="space-y-3">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((index) => (
        <div key={index} className="rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4">
          <span className="skeleton-shimmer block h-4 w-1/3 rounded" />
          <span className="skeleton-shimmer mt-3 block h-5 w-2/3 rounded" />
          <span className="skeleton-shimmer mt-2 block h-4 w-1/2 rounded" />
        </div>
      ))}
    </div>
  );
}

export function PatientRefreshButton({ refreshing, onRefresh }: { refreshing: boolean; onRefresh: () => void }) {
  return (
    <button type="button" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing} aria-label={refreshing ? "Đang làm mới" : "Làm mới"} title="Làm mới" className="public-button-secondary inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg disabled:opacity-60">
      <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
    </button>
  );
}

export function PatientPageError({ message, onRetry, retrying = false, hasData = false }: {
  message: string; onRetry: () => void; retrying?: boolean; hasData?: boolean;
}) {
  return (
    <div role="alert" className="rounded-xl border border-[var(--public-danger)] bg-[var(--public-surface)] p-5">
      <p className="flex items-start gap-2 text-sm font-semibold text-[var(--public-danger)]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {hasData ? "Chưa làm mới được dữ liệu" : "Chưa tải được dữ liệu"}
      </p>
      <p className="mt-1.5 text-sm text-[var(--public-text-soft)]">{message}</p>
      {hasData ? <p className="mt-1 text-sm text-[var(--public-muted)]">Đang hiển thị dữ liệu đã tải trước đó.</p> : null}
      <button type="button" onClick={onRetry} disabled={retrying} aria-busy={retrying} className="public-button-secondary disabled:opacity-60 mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold">
        <RefreshCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} aria-hidden="true" />
        {retrying ? "Đang thử lại…" : "Thử lại"}
      </button>
    </div>
  );
}

// Lời mời hành động, không phải lời xin lỗi: nói đây là nơi nào, rồi đưa nút làm việc tiếp theo.
export function PatientEmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-6 text-center">
      <h2 className="font-bold">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[var(--public-muted)]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
