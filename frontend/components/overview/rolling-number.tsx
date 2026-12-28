"use client";

import { useLayoutEffect, useRef } from "react";

const DURATION = 700;

/** Số chạy từ giá trị đang hiện sang giá trị mới, nhanh rồi chậm dần. Tab đang ẩn hoặc máy bật giảm chuyển động thì hiện ngay. */
export function RollingNumber({ value, format }: { value: number | null; format: (value: number) => string }) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const formatRef = useRef(format);

  useLayoutEffect(() => {
    formatRef.current = format;
  });
  useLayoutEffect(() => {
    const element = node.current;
    if (!element || value === null) return;
    const from = shown.current;
    const show = (next: number) => {
      shown.current = next;
      element.textContent = formatRef.current(next);
    };
    if (from === value || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return show(value);
    // Ghi thẳng vào thẻ, không vẽ lại cả trang ở mỗi khung hình.
    let start = 0;
    let frame = 0;
    const tick = (now: number) => {
      start ||= now;
      const progress = Math.min(1, (now - start) / DURATION);
      show(progress === 1 ? value : from + (value - from) * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    show(from);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span ref={node}>{value === null ? "–" : format(value)}</span>;
}
