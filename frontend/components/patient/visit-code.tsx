"use client";

import { useCallback, useState } from "react";
import { QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { SmallDialog } from "@/components/public/small-dialog";
import { formatShortDate } from "@/lib/format";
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
  const when = [visit.startTime?.slice(0, 5), visit.appointmentDate ? formatShortDate(visit.appointmentDate) : null].filter(Boolean).join(", ");

  return (
    <SmallDialog title="Mã khám" onClose={onClose}>
      {/* Nền trắng và viền trống quanh mã để máy quét đọc được. */}
      <div className="mx-auto w-fit rounded-xl border border-[var(--public-border)] bg-white p-2">
        <QRCodeSVG value={visit.bookingCode} size={208} level="M" marginSize={2} title={`Mã QR ${visit.bookingCode}`} />
      </div>
      <p className="mt-3 text-lg font-bold tabular-nums">{visit.bookingCode}</p>
      {visit.patientName ? <p className="font-semibold">{visit.patientName}</p> : null}
      {when ? <p className="text-sm text-[var(--public-muted)]">Lịch khám {when}</p> : null}
      <p className="mt-3 text-sm font-semibold text-[var(--public-primary)]">{visitCounterText[counter].hint}</p>
      <p className="mt-1 text-xs text-[var(--public-muted)]">Không gửi ảnh mã này cho người khác.</p>
    </SmallDialog>
  );
}
