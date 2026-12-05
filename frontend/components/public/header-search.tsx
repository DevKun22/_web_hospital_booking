"use client";

import { CalendarCheck, CalendarPlus, Clock3, MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clearRecentSearches, useRecentSearches } from "@/features/search/recent-searches";
import { SearchField } from "@/features/search/search-field";
import { askKun, SEARCH_HEADING, SEARCH_ROW, SearchResults } from "@/features/search/search-results";
import { moveSearchFocus } from "@/features/search/use-option-keys";
import { usePublicDepartments } from "@/lib/public-lists-query";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

const MAX_DEPARTMENTS = 5;
const TILE = "block min-h-14 rounded-lg border border-[var(--public-border)] px-3 py-2 outline-none hover:border-[var(--public-primary)] focus-visible:border-[var(--public-primary)] focus-visible:ring-2 focus-visible:ring-[var(--public-primary)]";

// Chưa gõ: tìm gần đây, lối tắt và chuyên khoa gợi ý.
function SearchStart({ onPick, onDone, lookupHref, onLookup }: { onPick: (keyword: string) => void; onDone: () => void; lookupHref: string; onLookup: (event: React.MouseEvent) => void }) {
  const recent = useRecentSearches();
  const departments = usePublicDepartments().data ?? [];
  return (
    <div className="grid gap-x-6 p-2 pb-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div>
        {recent.length ? (
          <section aria-label="Tìm gần đây">
            <div className="flex items-center justify-between">
              <h3 className={SEARCH_HEADING}>Tìm gần đây</h3>
              <button type="button" onClick={clearRecentSearches} className="min-h-9 px-3 pt-2 text-xs font-semibold text-[var(--public-primary)]">Xóa</button>
            </div>
            <ul>
              {recent.map((item) => (
                <li key={item}>
                  <button type="button" data-search-option onClick={() => onPick(item)} className={SEARCH_ROW}>
                    <Clock3 className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                    <span className="truncate text-sm">{item}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section aria-label="Lối tắt">
          <h3 className={SEARCH_HEADING}>Lối tắt</h3>
          <Link href="/dat-lich" onClick={onDone} data-search-option className={SEARCH_ROW}><CalendarPlus className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />Đặt lịch khám</Link>
          <Link href={lookupHref} onClick={(event) => { onDone(); onLookup(event); }} data-search-option className={SEARCH_ROW}><CalendarCheck className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />Tra cứu lịch hẹn</Link>
          <button type="button" data-search-option onClick={() => askKun("", onDone)} className={SEARCH_ROW}><MessageCircle className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" /><span className="text-sm">Hỏi Kun</span></button>
        </section>
      </div>
      <section aria-label="Chuyên khoa gợi ý">
        <h3 className={SEARCH_HEADING}>Chuyên khoa</h3>
        <ul className="grid grid-cols-2 gap-2 px-3 sm:px-1">
          {departments.slice(0, MAX_DEPARTMENTS).map((item) => (
            <li key={item.id}>
              <Link href={item.slug ? `/chuyen-khoa/${item.slug}` : `/bac-si?departmentId=${item.id}`} onClick={onDone} data-search-option className={TILE}>
                <span className="block truncate text-sm font-medium text-[var(--public-ink)]">{item.name}</span>
                <span className="block truncate text-xs text-[var(--public-muted)]">{(item.symptomKeywords || []).slice(0, 2).join(", ")}</span>
              </Link>
            </li>
          ))}
          <li><Link href="/chuyen-khoa" onClick={onDone} data-search-option className={`${TILE} flex items-center text-sm font-semibold text-[var(--public-primary)]`}>Xem tất cả</Link></li>
        </ul>
      </section>
    </div>
  );
}

function SearchDialog({ top, onClose, lookupHref, onLookup }: { top: number; onClose: () => void; lookupHref: string; onLookup: (event: React.MouseEvent) => void }) {
  const [keyword, setKeyword] = useState("");
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useDialogA11y(true, panelRef, onClose, { lockScroll: "always" });
  // Đặt con trỏ vào ô nhập sau khi hộp thoại đã ghi nhớ nơi mở, để đóng lại thì tiêu điểm trở về đúng nút.
  useEffect(() => inputRef.current?.focus(), []);

  return (
    <div className="public-site fixed inset-x-0 bottom-0 z-[var(--z-popover)] max-sm:!top-0" style={{ top }}>
      <div aria-hidden="true" onClick={onClose} className="search-fade absolute inset-0 bg-slate-950/55" />
      <div
        ref={panelRef}
        id="public-header-search"
        role="dialog"
        aria-modal="true"
        aria-label="Tìm kiếm"
        onKeyDown={moveSearchFocus}
        className="search-drop relative mx-auto flex max-h-[calc(100%-1.5rem)] w-full max-w-3xl flex-col overflow-hidden bg-[var(--public-surface)] text-[var(--public-ink)] shadow-2xl max-sm:h-full max-sm:max-h-full sm:mt-3 sm:w-[calc(100%-2rem)] sm:rounded-2xl"
      >
        <div className="flex items-center gap-2 border-b-2 border-[var(--public-primary)] p-2">
          <div className="min-w-0 flex-1">
            <SearchField
              ref={inputRef}
              value={keyword}
              onChange={setKeyword}
              onDone={onClose}
              className="h-12 w-full rounded-lg border-0 bg-transparent pl-12 pr-12 text-base text-[var(--public-ink)] outline-none placeholder:text-[var(--public-muted)]"
            />
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng tìm kiếm" className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-xs font-semibold text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)]">
            <X className="h-5 w-5 sm:hidden" aria-hidden="true" />
            <kbd className="rounded border font-sans border-[var(--public-border)] px-1.5 py-0.5 max-sm:hidden">Esc</kbd>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {keyword.trim().length >= 2 ? (
            <SearchResults keyword={keyword} onDone={onClose} />
          ) : (
            <SearchStart onPick={(value) => { setKeyword(value); inputRef.current?.focus(); }} onDone={onClose} lookupHref={lookupHref} onLookup={onLookup} />
          )}
        </div>
        <p className="border-t border-[var(--public-divider)] px-4 py-2 text-xs text-[var(--public-muted)] max-sm:hidden">Phím mũi tên để chọn, Enter để mở.</p>
      </div>
    </div>
  );
}

/** Khung tìm kiếm trượt xuống từ thanh đầu trang, phần trang phía sau tối lại; điện thoại mở toàn màn hình. Gắn thẳng vào body vì thanh đầu trang tạo khung riêng cho phần tử cố định. */
export function HeaderSearch({ open, ...props }: { open: boolean; top: number; onClose: () => void; lookupHref: string; onLookup: (event: React.MouseEvent) => void }) {
  return open ? createPortal(<SearchDialog {...props} />, document.body) : null;
}
