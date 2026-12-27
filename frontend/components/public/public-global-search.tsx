"use client";

import { useEffect, useRef, useState } from "react";
import { SearchField } from "@/features/search/search-field";
import { moveSearchFocus } from "@/features/search/use-option-keys";
import { lazyOverlay } from "@/lib/lazy-overlay";

const SearchResults = lazyOverlay(() => import("@/features/search/search-results").then((module) => module.SearchResults));
const SearchStart = lazyOverlay(() => import("@/features/search/search-start").then((module) => module.SearchStart));
const HeaderSearch = lazyOverlay(() => import("@/components/public/header-search").then((module) => module.default));

// Ô tìm lớn ở đầu trang chủ: nền trắng nổi trên nền hero, kết quả thả xuống ngay dưới ô.
// Trên điện thoại, bàn phím chiếm nửa màn hình nên chạm vào ô thì mở khung tìm toàn màn hình (cùng khung với nút tìm ở đầu trang).
export function PublicGlobalSearch() {
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hasQuery = keyword.trim().length >= 2;
  const showPanel = open;
  const done = () => {
    setOpen(false);
    setKeyword("");
  };

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <div
      ref={rootRef}
      className="relative w-full"
      onPointerEnter={() => { void SearchStart.preload(); void SearchResults.preload(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
        else moveSearchFocus(event);
      }}
    >
      <SearchField
        value={keyword}
        onChange={(value) => { setKeyword(value); setOpen(true); }}
        onFocus={(event) => {
          if (window.matchMedia("(max-width: 639px)").matches) {
            event.currentTarget.blur();
            setFullScreen(true);
          } else setOpen(true);
        }}
        onDone={done}
        className="h-14 w-full rounded-xl border border-transparent bg-white pl-12 pr-16 placeholder-shown:pr-3 text-base text-slate-900 shadow-lg outline-none transition placeholder:text-slate-500 focus:ring-4 focus:ring-white/40"
      />
      {showPanel ? (
        <div
          className="header-menu-in absolute left-0 right-0 top-[calc(100%+0.5rem)] z-[var(--z-popover)] max-h-[min(26rem,58vh)] overflow-y-auto overscroll-contain rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] shadow-[0_20px_60px_rgba(15,23,42,0.18)]"
        >
          {hasQuery ? (
            <SearchResults keyword={keyword} onDone={done} />
          ) : (
            <SearchStart onPick={(value) => { setKeyword(value); setOpen(true); }} onDone={done} />
          )}
        </div>
      ) : null}
      {fullScreen ? <HeaderSearch top={0} onClose={() => setFullScreen(false)} /> : null}
    </div>
  );
}
