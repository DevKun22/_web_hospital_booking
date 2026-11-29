import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/branding/brand-logo";

type Action = { label: string; href?: string; onClick?: () => void; primary?: boolean };

// Trang trạng thái toàn màn hình có thương hiệu (không tìm thấy trang, lỗi hệ thống): logo, mã ngắn, một câu giải thích, tối đa ba lối đi.
// Dùng bảng màu --public-* nên khớp chế độ sáng và tối của website công khai.
export function StatusPage({ code, title, description, actions, children }: { code: string; title: string; description: string; actions: Action[]; children?: ReactNode }) {
  const cls = (primary?: boolean) =>
    `${primary ? "public-button-primary" : "public-button-secondary"} inline-flex min-h-11 items-center justify-center rounded-lg px-5 text-sm font-semibold`;
  return (
    <main id="main-content" className="public-site flex min-h-screen flex-col items-center justify-center bg-[var(--public-canvas)] px-4 py-12 text-center text-[var(--public-ink)]">
      <Link href="/" aria-label="Về trang chủ" className="mb-8 inline-flex"><BrandLogo variant="horizontal" size="md" /></Link>
      <p className="text-5xl font-bold tabular-nums text-[var(--public-primary)] sm:text-6xl">{code}</p>
      <h1 className="mt-3 text-xl font-semibold sm:text-2xl">{title}</h1>
      <p className="mt-2 max-w-md text-base text-[var(--public-muted)]">{description}</p>
      <div className="mt-6 flex w-full max-w-sm flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
        {actions.map((action) =>
          action.href ? (
            <Link key={action.label} href={action.href} className={cls(action.primary)}>{action.label}</Link>
          ) : (
            <button key={action.label} type="button" onClick={action.onClick} className={cls(action.primary)}>{action.label}</button>
          ),
        )}
      </div>
      {children}
    </main>
  );
}
