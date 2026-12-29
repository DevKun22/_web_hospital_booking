"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { handleSamePageClick } from "@/lib/scroll-top";

export type BottomNavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Trang đang xem thuộc mục này. */
  active: boolean;
  /** Hành động chính: biểu tượng nằm trong vòng tròn đặc. */
  highlight?: boolean;
} & (
  | { href: string; prefetch?: false }
  // Mục mở tấm trượt thay vì chuyển trang.
  | { expanded: boolean; onOpen: () => void }
);

const opensElsewhere = (event: MouseEvent) => event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

// Thanh điều hướng dưới dùng chung cho trang công khai và cổng tài khoản (dưới 1024px). Mọi mục nằm gọn trong thanh; vạch trượt tới mục
// vừa bấm ngay, không đợi trang mới tải xong. Trang cần khoảng chừa phía dưới thì thêm lớp public-has-bottom-nav.
export function BottomNavBar({ label, pathname, items }: { label: string; pathname: string; items: BottomNavItem[] }) {
  // Mục vừa bấm chỉ có hiệu lực khi còn ở trang lúc bấm; sang trang mới thì theo đường dẫn.
  const [pressed, setPressed] = useState<{ key: string; from: string } | null>(null);
  const current =
    items.find((item) => "expanded" in item && item.expanded)
    ?? (pressed?.from === pathname ? items.find((item) => item.key === pressed.key) : undefined)
    ?? items.find((item) => item.active);
  const position = current ? items.indexOf(current) : -1;

  return (
    <nav aria-label={label} className="public-bottom-nav lg:hidden">
      <ul className="relative mx-auto grid max-w-xl grid-cols-5">
        {items.map((item) => {
          const { key, label: text, icon: Icon, active, highlight } = item;
          const marked = item === current;
          const content = (
            <>
              <span className={`flex h-[34px] items-center justify-center ${highlight ? "w-[34px] rounded-full bg-[var(--public-solid)] text-white" : ""}`}>
                <Icon className="h-[22px] w-[22px]" strokeWidth={marked ? 2.25 : 1.75} aria-hidden="true" />
              </span>
              <span>{text}</span>
            </>
          );
          return (
            <li key={key}>
              {"href" in item ? (
                <Link
                  href={item.href}
                  prefetch={item.prefetch}
                  aria-current={active ? "page" : undefined}
                  data-active={marked}
                  className="public-bottom-nav__item"
                  onClick={(event) => {
                    // Bấm lại đúng trang đang xem thì cuộn lên đầu.
                    if (!handleSamePageClick(event, pathname, item.href) && !opensElsewhere(event)) setPressed({ key, from: pathname });
                  }}
                >
                  {content}
                </Link>
              ) : (
                <button type="button" onClick={item.onOpen} aria-haspopup="dialog" aria-expanded={item.expanded} data-active={marked} className="public-bottom-nav__item w-full">
                  {content}
                </button>
              )}
            </li>
          );
        })}
        {position >= 0 ? <li aria-hidden="true" className="public-bottom-nav__marker" style={{ transform: `translateX(${position * 100}%)` }} /> : null}
      </ul>
    </nav>
  );
}

export type SheetLink = { href: string; label: string; hint: string; icon: LucideIcon };

export const sheetRowClass = (current = false) => `flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${current ? "bg-[var(--public-primary-soft)]" : "hover:bg-[var(--public-surface-muted)]"}`;

/** Một dòng trong tấm trượt: biểu tượng, tên, mô tả ngắn. Dùng chung cho liên kết, nút và công tắc. */
export function SheetRow({ icon: Icon, label, hint, current = false }: { icon: LucideIcon; label: string; hint?: string; current?: boolean }) {
  return (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--public-primary-soft)] text-[var(--public-primary)]" aria-hidden="true">
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-base ${current ? "font-semibold text-[var(--public-primary-dark)]" : "font-medium"}`}>{label}</span>
        {hint ? <span className="block truncate text-sm text-[var(--public-muted)]">{hint}</span> : null}
      </span>
    </>
  );
}

/** Danh sách liên kết trong tấm trượt (nhóm Dịch vụ, menu). */
export function SheetLinks({ links, pathname, onNavigate }: { links: SheetLink[]; pathname: string; onNavigate: () => void }) {
  return (
    <ul className="mt-2 space-y-1">
      {links.map(({ href, ...row }) => {
        const current = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={sheetRowClass(current)}
            >
              <SheetRow {...row} current={current} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
