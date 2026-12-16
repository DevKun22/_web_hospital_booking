"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type DetailTab = { id: string; label: string; count?: number; content: ReactNode };

// Các mục của trang chi tiết (bác sĩ, chuyên khoa, gói khám) chia thành tab để khỏi cuộn dài. Mọi tab đều có sẵn trong HTML (tab chưa chọn chỉ bị ẩn)
// nên công cụ tìm kiếm vẫn đọc đủ. Liên kết tới một mục nằm trong tab khác (địa chỉ có #mã mục) tự mở tab đó rồi cuộn tới mục.
// Chỉ có một tab thì không hiện thanh tab, nội dung hiện thẳng.
export function DetailTabs({ tabs, label }: { tabs: DetailTab[]; label: string }) {
  const baseId = useId();
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const listRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [scrollRequest, setScrollRequest] = useState<{ tab: string; anchor: string } | null>(null);

  const scrollToContent = useCallback((target: HTMLElement) => {
    const bar = listRef.current;
    const header = bar ? parseFloat(getComputedStyle(bar).top) || 0 : 0;
    const offset = header + (bar?.getBoundingClientRect().height || 0) + 12;
    window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, []);

  const openForHash = useCallback(() => {
    let id: string;
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
    if (!id) return;
    const target = document.getElementById(id);
    const panel = target?.closest<HTMLElement>("[data-detail-panel]");
    const tab = panel?.dataset.detailPanel || tabs.find(item => item.id === id || `tab:${item.id}` === id)?.id;
    if (!tab) return;
    setScrollRequest({ tab, anchor: target && panel ? id : "" });
    setActive(tab);
  }, [tabs]);

  useEffect(() => {
    if (!scrollRequest || scrollRequest.tab !== active) return;
    const frame = window.requestAnimationFrame(() => {
      const target = scrollRequest.anchor ? document.getElementById(scrollRequest.anchor) : panelRef.current;
      if (target) scrollToContent(target);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, scrollRequest, scrollToContent]);

  useEffect(() => {
    const timer = window.setTimeout(openForHash, 0);
    window.addEventListener("hashchange", openForHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", openForHash);
    };
  }, [openForHash]);

  const select = (id: string, focus = false) => {
    setScrollRequest({ tab: id, anchor: "" });
    setActive(id);
    try {
      const contentTab = document.getElementById(id)?.closest<HTMLElement>("[data-detail-panel]")?.dataset.detailPanel;
      const hash = contentTab && contentTab !== id ? `tab:${id}` : id;
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${encodeURIComponent(hash)}`);
    } catch {
      // Bỏ qua nếu trình duyệt hạn chế replaceState.
    }
    window.requestAnimationFrame(() => {
      const btn = listRef.current?.querySelector<HTMLElement>(`[data-tab="${id}"]`);
      if (focus) btn?.focus({ preventScroll: true });
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((tab) => tab.id === active);
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length].id, true);
  };

  if (tabs.length === 1) return <div className="mt-6">{tabs[0].content}</div>;

  return (
    <div className="mt-6">
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="sticky top-14 z-[var(--z-sticky)] -mx-4 flex gap-1 overflow-x-auto border-b border-[var(--public-border)] bg-[var(--public-canvas)]/95 px-4 backdrop-blur [scrollbar-width:none] sm:mx-0 sm:px-0 xl:top-[4.25rem] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${baseId}-${tab.id}`}
              data-tab={tab.id}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(tab.id)}
              className={`relative inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 text-sm transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-center after:rounded-full after:bg-[var(--public-primary)] after:transition-transform motion-reduce:transition-none motion-reduce:after:transition-none ${selected ? "font-semibold text-[var(--public-primary)] after:scale-x-100" : "font-medium text-[var(--public-text-soft)] after:scale-x-0 hover:text-[var(--public-primary)]"}`}
            >
              {tab.label}
              {tab.count !== undefined ? <span className={`rounded-full px-1.5 text-xs tabular-nums ${selected ? "bg-[var(--public-primary-soft)]" : "bg-[var(--public-surface-muted)]"}`}>{tab.count}</span> : null}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          ref={tab.id === active ? panelRef : undefined}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-${tab.id}`}
          data-detail-panel={tab.id}
          hidden={tab.id !== active}
          tabIndex={0}
          className="detail-panel pt-5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-primary)] [&>section:first-child]:mt-0 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
