import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import styles from "./home-sections.module.css";

// Tiêu đề của ba mục bác sĩ, gói khám và bài viết.
export function HomeSectionHeading({ id, eyebrow, title, description, href, linkLabel }: {
  id: string; eyebrow?: string; title: string; description?: string; href: string; linkLabel: string;
}) {
  return <div className={styles.heading}>
    <div>{eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}<h2 id={id}>{title}</h2><span className={styles.titleLine} aria-hidden="true" />{description ? <p className={styles.description}>{description}</p> : null}</div>
    <Link prefetch={false} href={href} className={styles.textLink}>{linkLabel}<ArrowUpRight aria-hidden="true" size={16} /></Link>
  </div>;
}

// Khối nền, tiêu đề mục và khung chờ dùng chung cho các mục ở trang chủ.
export function Band({ id, tone = "plain", labelledBy, children }: { id?: string; tone?: "plain" | "tint" | "blue"; labelledBy?: string; children: ReactNode }) {
  const toneClass = tone === "tint" ? "bg-[var(--public-canvas)]" : tone === "blue" ? "bg-[var(--public-solid)] text-white" : "bg-[var(--public-surface)]";
  return (
    <section id={id} aria-labelledby={labelledBy} className={`${toneClass}`}>
      <div className="ui-container py-6 sm:py-12">{children}</div>
    </section>
  );
}

// Tiêu đề mục: tên bên trái, liên kết "Xem tất cả" bên phải trên cùng một dòng. Gạch nhấn và mô tả chỉ hiện từ khổ sm (điện thoại cần gọn).
export function SectionTitle({ id, title, description, href, linkLabel, onBlue = false }: { id: string; title: string; description?: string; href?: string; linkLabel?: string; onBlue?: boolean }) {
  return (
    <div data-reveal="up" className="flex items-start justify-between gap-x-4">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-xl font-bold sm:text-2xl">{title}</h2>
        <span aria-hidden="true" className={`mt-2 block h-[3px] w-10 rounded max-sm:hidden ${onBlue ? "bg-white/80" : "bg-[var(--public-care-mint)]"}`} />
        {description ? <p className={`mt-2 hidden text-base sm:block ${onBlue ? "text-white/90" : "text-[var(--public-muted)]"}`}>{description}</p> : null}
      </div>
      {href && linkLabel ? <Link prefetch={false} href={href} className={`shrink-0 whitespace-nowrap py-1 text-sm font-semibold underline underline-offset-4 ${onBlue ? "text-white" : "text-[var(--public-primary)]"}`}>{linkLabel}</Link> : null}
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
