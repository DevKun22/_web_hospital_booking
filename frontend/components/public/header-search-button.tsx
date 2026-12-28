"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isModalOpen } from "@/lib/modal-freeze";

const USED_KEY = "devkuncare-search-used";
const PEEK_AFTER_MS = 2000;
const PEEK_FOR_MS = 3000;
const PEEK_REST_MS = 12_000;
const GAP_PX = 8;

/**
 * Nút kính lúp ở thanh đầu trang. Trang chủ không còn ô tìm riêng, nên nút tự nở sang trái thành ô có chữ rồi thu lại, lặp thưa cho tới khi
 * người dùng đã bấm tìm một lần trong phiên; rê chuột cũng nở.
 * Ô nở đè lên khoảng trống bên trái, không đẩy mục nào; thiếu chỗ thì giữ nguyên icon.
 */
export function HeaderSearchButton({ hint, open, peek, onToggle, onPreload }: { hint: string; open: boolean; peek: boolean; onToggle: () => void; onPreload: () => void }) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const usedRef = useRef(false);
  const [wide, setWide] = useState(false);

  const hasRoom = () => {
    const button = buttonRef.current?.getBoundingClientRect();
    const row = buttonRef.current?.closest("header");
    if (!button?.width || !row) return false;
    const edges = [...row.querySelectorAll("a, button")].map((item) => item.getBoundingClientRect()).filter((item) => item.width && item.right <= button.left + 1).map((item) => item.right);
    return button.right - (pillRef.current?.offsetWidth ?? 0) >= Math.max(0, ...edges) + GAP_PX;
  };

  useEffect(() => {
    if (!peek || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (window.sessionStorage.getItem(USED_KEY)) return;
    } catch {
      // Trình duyệt chặn bộ nhớ tạm thì vẫn nở, tới khi bấm.
    }
    let timer = window.setTimeout(function show() {
      if (usedRef.current) return;
      if (!document.hidden && !isModalOpen() && hasRoom()) setWide(true);
      timer = window.setTimeout(() => {
        // Đang rê chuột trên nút thì để nguyên, rời chuột mới thu.
        if (!buttonRef.current?.matches(":hover")) setWide(false);
        timer = window.setTimeout(show, PEEK_REST_MS);
      }, PEEK_FOR_MS);
    }, PEEK_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [peek]);

  const press = () => {
    usedRef.current = true;
    try {
      window.sessionStorage.setItem(USED_KEY, "1");
    } catch {
      // Trình duyệt chặn bộ nhớ tạm: chỉ nhớ tới khi rời trang.
    }
    setWide(false);
    onToggle();
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={press}
      onPointerEnter={(event) => { onPreload(); if (event.pointerType === "mouse" && hasRoom()) setWide(true); }}
      onPointerLeave={() => setWide(false)}
      aria-label="Tìm bác sĩ, chuyên khoa, gói khám"
      aria-expanded={open}
      aria-controls="public-header-search"
      data-wide={wide}
      className="search-peek relative h-11 w-11 shrink-0 rounded-lg text-[var(--public-text-soft)] hover:text-[var(--public-primary)]"
    >
      <span ref={pillRef} className="search-peek__pill absolute right-0 top-0 flex h-11 items-center whitespace-nowrap rounded-lg bg-[var(--public-primary-soft)] pl-3.5 text-sm font-medium text-[var(--public-ink)]">
        {hint}
        <span className="w-11" />
      </span>
      <Search className="absolute left-3 top-3 h-5 w-5" aria-hidden="true" />
    </button>
  );
}
