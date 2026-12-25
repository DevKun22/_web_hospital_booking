"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { forwardRef, useId, type FocusEvent } from "react";
import { rememberSearch } from "@/features/search/recent-searches";

type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  onDone: () => void;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
  className: string;
};

// Ô nhập từ khóa: Enter mở trang kết quả đầy đủ, nút xóa trả con trỏ về ô.
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField({ value, onChange, onDone, onFocus, className }, ref) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="relative">
      <label className="sr-only" htmlFor={id}>Tìm kiếm trên website</label>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--public-primary)]" aria-hidden="true" />
      <input
        ref={ref}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || value.trim().length < 2) return;
          event.preventDefault();
          rememberSearch(value);
          onDone();
          router.push(`/tim-kiem?q=${encodeURIComponent(value.trim())}`);
        }}
        placeholder="Tìm bác sĩ, chuyên khoa, gói khám"
        autoComplete="off"
        enterKeyHint="search"
        role="searchbox"
        className={className}
      />
      {value ? (
        <button
          type="button"
          onClick={(event) => {
            onChange("");
            event.currentTarget.parentElement?.querySelector("input")?.focus();
          }}
          className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--public-muted)] hover:bg-[var(--public-primary-soft)]"
          aria-label="Xóa từ khóa tìm kiếm"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
});
