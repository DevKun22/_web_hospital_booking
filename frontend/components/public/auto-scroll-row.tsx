"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { isModalOpen } from "@/lib/modal-freeze";

const INTERVAL_MS = 5000;
const IDLE_PAUSE_MS = 8000;

// Hàng thẻ cuộn ngang của trang chủ (chuyên khoa, bác sĩ, gói khám, kiến thức). Trên máy tính tự trượt một thẻ mỗi 5 giây rồi quay về đầu; chỉ có chấm trang báo vị trí (bấm chấm để tới vị trí đó), không có mũi tên hay nút dừng.
// Tự dừng khi: rê chuột hoặc focus bàn phím vào hàng, vuốt/cuộn tay (tạm dừng 8 giây), tab bị ẩn hoặc hàng ngoài màn hình, hoặc máy bật "giảm chuyển động".
// Điện thoại không tự chạy (vuốt ngang vốn tự nhiên, tự chạy dễ giật và hao pin). Ít thẻ hơn số vừa khung thì không có gì để chạy.
export function AutoScrollRow({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLUListElement | null>(null);
  // Số vị trí trượt được (số thẻ trừ số thẻ thấy cùng lúc, cộng một) và vị trí hiện tại, cho chấm trang.
  const [positions, setPositions] = useState(0);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let hovering = false;
    let focused = false;
    let visible = true;
    let idleUntil = 0;

    const tick = () => {
      if (hovering || focused || !visible || document.hidden || isModalOpen() || !desktop.matches || reduced.matches || Date.now() < idleUntil) return;
      if (row.scrollWidth <= row.clientWidth + 4) return;
      const first = row.children[0] as HTMLElement | undefined;
      if (!first) return;
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4;
      row.scrollTo({ left: atEnd ? 0 : row.scrollLeft + first.getBoundingClientRect().width + gap, behavior: "smooth" });
    };

    const measure = () => {
      const first = row.children[0] as HTMLElement | undefined;
      if (!first || row.scrollWidth <= row.clientWidth + 4) {
        setPositions(0);
        return;
      }
      const step = first.getBoundingClientRect().width + (parseFloat(getComputedStyle(row).columnGap) || 0);
      setPositions(Math.max(1, Math.round((row.scrollWidth - row.clientWidth) / step) + 1));
      setCurrent(Math.min(Math.round(row.scrollLeft / step), Math.round((row.scrollWidth - row.clientWidth) / step)));
    };
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    row.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    const idle = () => {
      idleUntil = Date.now() + IDLE_PAUSE_MS;
    };
    const enter = () => { hovering = true; };
    const leave = () => { hovering = false; idle(); };
    const focusIn = () => { focused = true; };
    const focusOut = () => { focused = false; idle(); };

    row.addEventListener("pointerenter", enter);
    row.addEventListener("pointerleave", leave);
    row.addEventListener("focusin", focusIn);
    row.addEventListener("focusout", focusOut);
    row.addEventListener("wheel", idle, { passive: true });
    row.addEventListener("touchstart", idle, { passive: true });
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.3 });
    observer.observe(row);
    const timer = window.setInterval(tick, INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      row.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      observer.disconnect();
      row.removeEventListener("pointerenter", enter);
      row.removeEventListener("pointerleave", leave);
      row.removeEventListener("focusin", focusIn);
      row.removeEventListener("focusout", focusOut);
      row.removeEventListener("wheel", idle);
      row.removeEventListener("touchstart", idle);
    };
  }, []);

  const goTo = (index: number) => {
    const row = ref.current;
    const first = row?.children[0] as HTMLElement | undefined;
    if (!row || !first) return;
    row.scrollTo({ left: index * (first.getBoundingClientRect().width + (parseFloat(getComputedStyle(row).columnGap) || 0)), behavior: "smooth" });
  };

  return (
    <>
      <ul ref={ref} data-reveal-group="up" className={`hscroll ${className}`}>
        {children}
      </ul>
      {positions > 1 ? (
        <div className="mt-3 flex items-center justify-center" role="group" aria-label="Vị trí trong danh sách">
          {Array.from({ length: positions }, (_, index) => (
            <button key={index} type="button" onClick={() => goTo(index)} aria-label={`Tới vị trí ${index + 1}`} aria-current={index === current ? "true" : undefined} className="group flex h-6 w-5 items-center justify-center">
              <span className={`block h-1.5 rounded-full transition-all motion-reduce:transition-none ${index === current ? "w-4 bg-[var(--public-primary)]" : "w-1.5 bg-[var(--public-border)] group-hover:bg-[var(--public-muted)]"}`} />
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
