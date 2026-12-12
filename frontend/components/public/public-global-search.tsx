"use client";

import { useEffect, useRef, useState } from "react";
import { SearchField } from "@/features/search/search-field";
import dynamic from "next/dynamic";
import { moveSearchFocus } from "@/features/search/use-option-keys";

const SearchResults = dynamic(() => import("@/features/search/search-results").then((module) => module.SearchResults), { ssr: false });
const QUICK_SUGGESTIONS = ["Tim mạch", "Nhi khoa", "Khám tổng quát", "Da liễu"];

// Ô tìm lớn ở đầu trang chủ: nền trắng nổi trên nền hero, kết quả thả xuống ngay dưới ô.
export function PublicGlobalSearch() {
  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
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
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
        else moveSearchFocus(event);
      }}
    >
      <SearchField
        value={keyword}
        onChange={(value) => { setKeyword(value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onDone={done}
        className="h-14 w-full rounded-xl border border-transparent bg-white pl-12 pr-12 text-base text-slate-900 shadow-lg outline-none transition placeholder:text-slate-500 focus:ring-4 focus:ring-white/40"
      />
      {showPanel ? (
        <div
          className="header-menu-in absolute left-0 right-0 top-[calc(100%+0.5rem)] z-[var(--z-popover)] max-h-[min(26rem,58vh)] overflow-y-auto rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] shadow-[0_20px_60px_rgba(15,23,42,0.18)]"
        >
          {hasQuery ? (
            <SearchResults keyword={keyword} onDone={done} />
          ) : (
            <div className="p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--public-muted)]">Tìm nhanh</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setKeyword(item);
                      setOpen(true);
                    }}
                    className="min-h-9 rounded-full border border-[var(--public-border)] bg-[var(--public-surface-muted)] px-3 text-sm font-medium text-[var(--public-ink)] transition hover:border-[var(--public-primary)] hover:bg-[var(--public-primary-soft)] hover:text-[var(--public-primary-dark)]"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
