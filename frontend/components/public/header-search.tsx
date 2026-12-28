"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { SearchField } from "@/features/search/search-field";
import { SearchResults } from "@/features/search/search-results";
import { SearchStart } from "@/features/search/search-start";
import { moveSearchFocus } from "@/features/search/use-option-keys";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

/** Vị trí mở: mép dưới thanh đầu trang và khoảng cách từ mép phải trang tới nút kính lúp. */
export type SearchAnchor = { top: number; right: number };

const LEAVE_MS = 140;
/** Cuộn quá chừng này mới coi là người dùng đã rời việc tìm, tránh đóng vì chạm nhẹ. */
const SCROLL_AWAY_PX = 24;

// Khung ẩn vì người dùng cuộn trang thì giữ từ đang gõ để mở lại gõ tiếp; đóng bằng dấu X, Esc hoặc đã chọn xong thì bỏ.
let draft = "";

// Khung tìm kiếm: một ô nhập và kết quả. Chưa gõ thì gợi ý từ khóa vừa tìm và các chuyên khoa đang có.
function SearchDialog({ anchor, onClose }: { anchor: SearchAnchor; onClose: () => void }) {
  const [keyword, setKeyword] = useState(draft);
  const [leaving, setLeaving] = useState(false);
  const keywordRef = useRef(keyword);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const change = (value: string) => {
    keywordRef.current = value;
    setKeyword(value);
  };
  const leave = useCallback((keep: boolean) => {
    draft = keep ? keywordRef.current : "";
    setLeaving(true);
  }, []);
  const dismiss = useCallback(() => leave(false), [leave]);
  const done = () => {
    draft = "";
    onClose();
  };

  // Máy tính không khóa cuộn: cuộn trang là khung tự ẩn. Điện thoại khung phủ kín nên vẫn khóa trang phía sau.
  useDialogA11y(true, panelRef, dismiss);
  // Đặt con trỏ vào ô nhập sau khi hộp thoại đã ghi nhớ nơi mở, để đóng lại thì tiêu điểm trở về đúng nút.
  useEffect(() => inputRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onClose, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onClose]);
  useEffect(() => {
    if (window.matchMedia("(max-width: 639px)").matches) return;
    const start = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - start) > SCROLL_AWAY_PX) leave(true);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [leave]);

  return (
    <div data-leaving={leaving} className="search-layer public-site fixed inset-x-0 bottom-0 z-[var(--z-popover)] max-sm:!top-0" style={{ top: anchor.top, "--search-right": `${anchor.right}px` } as CSSProperties}>
      <div aria-hidden="true" onClick={dismiss} className="search-fade absolute inset-0 bg-slate-950/40" />
      <div
        ref={panelRef}
        id="public-header-search"
        role="dialog"
        aria-modal="true"
        aria-label="Tìm kiếm"
        onKeyDown={moveSearchFocus}
        className="search-drop flex flex-col overflow-hidden bg-[var(--public-surface)] text-[var(--public-ink)] shadow-2xl max-sm:relative max-sm:h-full sm:absolute sm:top-2 sm:max-h-[calc(100%-1.5rem)] sm:w-[min(35rem,calc(100%-2rem))] sm:rounded-2xl"
      >
        <div className="flex items-center gap-2 border-b-2 border-[var(--public-primary)] p-1.5">
          <div className="min-w-0 flex-1">
            <SearchField
              ref={inputRef}
              value={keyword}
              onChange={change}
              onDone={done}
              className="h-11 w-full rounded-lg border-0 bg-transparent pl-12 pr-16 placeholder-shown:pr-3 text-base text-[var(--public-ink)] !shadow-none !outline-none !ring-0 placeholder:text-[var(--public-muted)]"
            />
          </div>
          <button type="button" onClick={dismiss} aria-label="Đóng tìm kiếm" className="inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {keyword.trim().length >= 2 ? (
            <SearchResults keyword={keyword} onDone={done} />
          ) : (
            <SearchStart onPick={(value) => { change(value); inputRef.current?.focus(); }} onDone={done} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Khung tìm kiếm mở ngay dưới nút kính lúp; điện thoại mở toàn màn hình. Gắn thẳng vào body vì thanh đầu trang tạo khung riêng cho phần tử cố định. */
export default function HeaderSearch({ anchor, onClose }: { anchor: SearchAnchor; onClose: () => void }) {
  return createPortal(<SearchDialog anchor={anchor} onClose={onClose} />, document.body);
}
