"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { scrollProgress } from "@/lib/scroll-progress";
import { scrollToSection } from "@/lib/scroll-top";

// Quy trình và bốn mục dịch vụ nằm ngay trong hàng điều hướng chính (không gọi API). Ở trang chủ là liên kết cuộn tới đúng mục (mục đang xem tô đậm, vạch dưới header
// chạy theo tiến độ cuộn); ở các trang khác dẫn tới trang tương ứng. Dưới 1280px các mục này nằm ở nhóm Dịch vụ của thanh dưới và trong menu.

const ITEMS = [
  { key: "process", label: "Quy trình", href: "/huong-dan/dat-lich", anchor: "quy-trinh" },
  { key: "departments", label: "Chuyên khoa", href: "/chuyen-khoa", anchor: "departments" },
  { key: "doctors", label: "Bác sĩ", href: "/bac-si", anchor: "doctors" },
  { key: "packages", label: "Gói khám", href: "/goi-kham", anchor: "packages" },
  { key: "articles", label: "Kiến thức", href: "/kien-thuc", anchor: "kien-thuc" },
] as const;

const isActivePath = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

const INLINE_CLASS = "whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors";
const INLINE_ACTIVE = "font-semibold text-[var(--public-primary)]";
const INLINE_IDLE = "text-[var(--public-text-soft)] hover:text-[var(--public-primary)]";

export type ServiceNavState = {
  home: boolean;
  pathname: string;
  items: readonly (typeof ITEMS)[number][];
  active: string;
};

export function useServiceNav(pathname: string): ServiceNavState {
  const home = pathname === "/";
  const [present, setPresent] = useState<string[] | null>(null);
  const [active, setActive] = useState("");

  // Trang chủ: chỉ giữ những mục thật sự có trên trang (quản trị có thể tắt mục), theo dõi mục đang xem và tiến độ cuộn.
  useEffect(() => {
    if (!home) return;
    const found = ITEMS.filter((item) => document.getElementById(item.anchor));
    const timer = window.setTimeout(() => setPresent(found.map((item) => item.key)), 0);

    // Mục đang xem: mục có đầu gần đường ngang 30% chiều cao màn hình nhất (đã cuộn qua nó); ở đầu trang (chưa tới mục nào) hoặc đã cuộn khỏi hẳn mục đó thì không mục nào sáng.
    let frame = 0;
    const compute = () => {
      frame = 0;
      const line = window.innerHeight * 0.3;
      let current = "";
      let best = -Infinity;
      for (const item of found) {
        const rect = document.getElementById(item.anchor)?.getBoundingClientRect();
        if (rect && rect.top <= line && rect.bottom > 0 && rect.top > best) {
          best = rect.top;
          current = item.key;
        }
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(compute);
    };
    compute();
    const hash = window.location.hash.slice(1);
    const realign = hash && found.some((item) => item.anchor === hash)
      ? window.setTimeout(() => scrollToSection(hash, "auto"), 600)
      : 0;
    // Đổi địa chỉ sang #mục (gõ địa chỉ, nút Quay lại): trình duyệt cuộn theo lề riêng của nó, nên căn lại theo chiều cao đầu trang thật.
    const onHash = () => {
      const id = window.location.hash.slice(1);
      if (found.some((item) => item.anchor === id)) scrollToSection(id, "auto");
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      window.clearTimeout(timer);
      if (realign) window.clearTimeout(realign);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [home]);

  const items = home && present ? ITEMS.filter((item) => present.includes(item.key)) : ITEMS;
  return { home, pathname, items, active };
}

function NavLink({ nav, item }: { nav: ServiceNavState; item: (typeof ITEMS)[number] }) {
  const current = nav.home ? nav.active === item.key : isActivePath(nav.pathname, item.href);
  const className = `${INLINE_CLASS} ${current ? INLINE_ACTIVE : INLINE_IDLE}`;
  return nav.home ? (
    <a
      href={`#${item.anchor}`}
      aria-current={current ? "location" : undefined}
      className={className}
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (scrollToSection(item.anchor)) event.preventDefault();
      }}
    >
      {item.label}
    </a>
  ) : (
    <Link href={item.href} aria-current={current ? "page" : undefined} className={className}>{item.label}</Link>
  );
}

/** Các mục nằm thẳng trong hàng điều hướng chính (từ 1280px). */
export function ServiceNavInline({ nav }: { nav: ServiceNavState }) {
  return (
    <>
      {nav.items.map((item) => <NavLink key={item.key} nav={nav} item={item} />)}
    </>
  );
}

/** Vạch tiến độ cuộn ở đáy header (chỉ trang chủ). */
export function ServiceNavProgress({ home }: { home: boolean }) {
  const barRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!home) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const content = document.getElementById("home-content");
      const bar = barRef.current;
      if (!content || !bar) return;
      const top = content.getBoundingClientRect().top + window.scrollY;
      bar.style.transform = `scaleX(${scrollProgress(window.scrollY, top, content.offsetHeight, window.innerHeight)})`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [home]);
  if (!home) return null;
  return <span ref={barRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-[var(--public-primary)]" />;
}
