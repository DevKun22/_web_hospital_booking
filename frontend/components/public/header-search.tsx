"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SearchField } from "@/features/search/search-field";
import { SearchResults } from "@/features/search/search-results";
import { SearchStart } from "@/features/search/search-start";
import { moveSearchFocus } from "@/features/search/use-option-keys";
import { useModalFreeze } from "@/lib/modal-freeze";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

// Khung tìm kiếm: một ô nhập và kết quả. Chưa gõ thì gợi ý từ khóa vừa tìm và các chuyên khoa đang có.
function SearchDialog({ top, onClose }: { top: number; onClose: () => void }) {
  const [keyword, setKeyword] = useState("");
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useDialogA11y(true, panelRef, onClose);
  useModalFreeze(true);
  // Đặt con trỏ vào ô nhập sau khi hộp thoại đã ghi nhớ nơi mở, để đóng lại thì tiêu điểm trở về đúng nút.
  useEffect(() => inputRef.current?.focus(), []);

  return (
    <div className="public-site fixed inset-x-0 bottom-0 z-[var(--z-popover)] max-sm:!top-0" style={{ top }}>
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-slate-950/55" />
      <div
        ref={panelRef}
        id="public-header-search"
        role="dialog"
        aria-modal="true"
        aria-label="Tìm kiếm"
        onKeyDown={moveSearchFocus}
        className="relative mx-auto flex max-h-[calc(100%-1.5rem)] w-full max-w-2xl flex-col overflow-hidden bg-[var(--public-surface)] text-[var(--public-ink)] shadow-2xl max-sm:h-full max-sm:max-h-full sm:mt-3 sm:w-[calc(100%-2rem)] sm:rounded-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--public-border)] p-2">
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
            <kbd className="rounded border border-[var(--public-border)] px-1.5 py-0.5 font-sans max-sm:hidden">Esc</kbd>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {keyword.trim().length >= 2 ? (
            <SearchResults keyword={keyword} onDone={onClose} />
          ) : (
            <SearchStart onPick={(value) => { setKeyword(value); inputRef.current?.focus(); }} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Khung tìm kiếm hiện ngay dưới thanh đầu trang, phần trang phía sau tối lại; điện thoại mở toàn màn hình. Gắn thẳng vào body vì thanh đầu trang tạo khung riêng cho phần tử cố định. */
export default function HeaderSearch({ top, onClose }: { top: number; onClose: () => void }) {
  return createPortal(<SearchDialog top={top} onClose={onClose} />, document.body);
}
