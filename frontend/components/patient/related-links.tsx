import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { RelatedRecords } from "@/lib/patient-portal-types";

/** Lịch hẹn, hóa đơn và phiếu khám của cùng một lần khám; mục đang xem hoặc chưa có thì ẩn. */
export function RelatedLinks({ related, current }: { related?: RelatedRecords; current: "appointment" | "invoice" | "record" | "prescription" }) {
  if (!related) return null;
  const links = [
    current !== "appointment" ? { href: `/tai-khoan/lich-hen/${related.appointmentId}`, label: "Lịch khám", note: "Ngày, giờ, bác sĩ" } : null,
    current !== "invoice" && related.invoiceId
      ? { href: `/tai-khoan/hoa-don/${related.invoiceId}`, label: "Hóa đơn", note: related.invoiceStatus === "UNPAID" ? "Chờ thanh toán" : "Chi phí lần khám" }
      : null,
    current !== "record" && related.recordId ? { href: `/tai-khoan/ho-so-suc-khoe/ket-qua/${related.recordId}`, label: "Phiếu khám", note: "Kết quả và đơn thuốc" } : null,
  ].filter((link) => link !== null);
  if (!links.length) return null;
  return (
    <section className="rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5">
      <h2 className="text-base font-bold">Liên quan</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-[var(--public-border)] p-3 text-sm hover:border-[var(--public-primary)]">
              <span>
                <span className="block font-semibold">{link.label}</span>
                <span className="block text-xs text-[var(--public-muted)]">{link.note}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
