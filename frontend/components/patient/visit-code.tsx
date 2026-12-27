"use client";

import { useCallback, useId, useRef, useState } from "react";
import { QrCode, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { formatShortDate } from "@/lib/format";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useDialogHistory } from "@/lib/use-dialog-history";
import { visitCounterText, type VisitCounter } from "@/lib/visit-code";

type Visit = { bookingCode: string; patientName?: string; appointmentDate?: string; startTime?: string };

/** Nút mở mã khám. Mọi thẻ dùng chung một mã lịch, chỉ khác tên nút và quầy cần đưa mã. */
export function VisitCodeButton({ visit, counter, label, primary = false, className = "" }: { visit: Visit; counter: VisitCounter; label?: string; primary?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${primary ? "public-button-primary" : "public-button-secondary"} inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold ${className}`}>
        <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
        {label ?? visitCounterText[counter].button}
      </button>
      {open ? <VisitCodeDialog visit={visit} counter={counter} onClose={close} /> : null}
    </>
  );
}

function VisitCodeDialog({ visit, counter, onClose }: { visit: Visit; counter: VisitCounter; onClose: () => void }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useDialogA11y(true, panel, onClose, { lockScroll: "always" });
  useDialogHistory(true, () => {
    onClose();
    return false;
  });
  const when = [visit.startTime?.slice(0, 5), visit.appointmentDate ? formatShortDate(visit.appointmentDate) : null].filter(Boolean).join(", ");

  return (
    <div className="public-site fixed inset-0 z-[var(--z-overlay)] flex items-end justify-center bg-[var(--scrim)] sm:items-center sm:p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} className="login-dialog-rise max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-t-3xl border border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] sm:rounded-3xl">
        <header className="flex items-center gap-3 border-b border-[var(--public-divider)] py-2 pl-5 pr-2">
          <h2 id={titleId} className="min-w-0 flex-1 text-lg font-bold">Mã khám</h2>
          <button type="button" autoFocus onClick={onClose} aria-label="Đóng" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-center">
          {/* Nền trắng và viền trống quanh mã để máy quét đọc được. */}
          <div className="mx-auto w-fit rounded-xl border border-[var(--public-border)] bg-white p-2">
            <QRCodeSVG value={visit.bookingCode} size={208} level="M" marginSize={2} title={`Mã QR ${visit.bookingCode}`} />
          </div>
          <p className="mt-3 text-lg font-bold tabular-nums">{visit.bookingCode}</p>
          {visit.patientName ? <p className="font-semibold">{visit.patientName}</p> : null}
          {when ? <p className="text-sm text-[var(--public-muted)]">Lịch khám {when}</p> : null}
          <p className="mt-3 text-sm font-semibold text-[var(--public-primary)]">{visitCounterText[counter].hint}</p>
          <p className="mt-1 text-xs text-[var(--public-muted)]">Không gửi ảnh mã này cho người khác.</p>
        </div>
      </div>
    </div>
  );
}
