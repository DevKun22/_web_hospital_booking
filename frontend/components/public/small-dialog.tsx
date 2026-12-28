"use client";

import { useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useDialogHistory } from "@/lib/use-dialog-history";

/** Khung nhỏ có tiêu đề và nút đóng: điện thoại trượt lên từ dưới, máy tính nằm giữa. Bấm ra ngoài, Esc hoặc nút quay lại đều đóng. */
export function SmallDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useDialogA11y(true, panel, onClose, { lockScroll: "always" });
  useDialogHistory(true, () => {
    onClose();
    return false;
  });
  return (
    <div className="public-site fixed inset-0 z-[var(--z-overlay)] flex items-end justify-center bg-[var(--scrim)] sm:items-center sm:p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} className="login-dialog-rise max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-t-3xl border border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] sm:rounded-3xl">
        <header className="flex items-center gap-3 border-b border-[var(--public-divider)] py-2 pl-5 pr-2">
          <h2 id={titleId} className="min-w-0 flex-1 text-lg font-bold">{title}</h2>
          <button type="button" autoFocus onClick={onClose} aria-label="Đóng" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-center">{children}</div>
      </div>
    </div>
  );
}
