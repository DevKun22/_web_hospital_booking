import Link from "next/link";
import type { ReactNode } from "react";

// Khối nền, tiêu đề mục và khung chờ dùng chung cho các mục ở trang chủ.
export function Band({ id, tone = "plain", labelledBy, children }: { id?: string; tone?: "plain" | "tint" | "blue"; labelledBy?: string; children: ReactNode }) {
  const toneClass = tone === "tint" ? "bg-[var(--public-canvas)]" : tone === "blue" ? "bg-[var(--public-solid)] text-white" : "bg-[var(--public-surface)]";
  return (
    <section id={id} aria-labelledby={labelledBy} className={`${toneClass}`}>
      <div className="ui-container py-9 sm:py-14 lg:py-16">{children}</div>
    </section>
  );
}

// Tiêu đề mục: tên bên trái, liên kết "Xem tất cả" bên phải trên cùng một dòng. Gạch nhấn và mô tả chỉ hiện từ khổ sm (điện thoại cần gọn).
export function SectionTitle({ id, title, description, eyebrow, href, linkLabel, onBlue = false }: { id: string; title: string; description?: string; eyebrow?: string; href?: string; linkLabel?: string; onBlue?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1">
        {eyebrow ? <p className={`mb-2 text-sm font-semibold ${onBlue ? "text-white/90" : "text-[var(--public-primary)]"}`}>{eyebrow}</p> : null}
        <h2 id={id} className="max-w-2xl text-2xl font-semibold leading-snug sm:text-3xl">{title}</h2>
        {description ? <p className={`mt-3 max-w-2xl text-base leading-7 ${onBlue ? "text-white/90" : "text-[var(--public-muted)]"}`}>{description}</p> : null}
      </div>
      {href && linkLabel ? <Link prefetch={false} href={href} className={`inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline ${onBlue ? "text-white" : "text-[var(--public-primary)]"}`}>{linkLabel}<span aria-hidden="true">→</span></Link> : null}
    </div>
  );
}

export function Skeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, index) => <span key={index} className="skeleton-shimmer block h-40 rounded-xl" />)}
    </div>
  );
}
