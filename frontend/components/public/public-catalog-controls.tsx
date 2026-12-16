"use client";

import { ChevronLeft, ChevronRight, RotateCcw, Search, X } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { FLAT_SEARCH_BUTTON_CLASS, FLAT_SEARCH_INPUT_CLASS } from "@/components/public/chip-styles";

// Tìm kiếm nguyên hàng ở mobile/tablet; desktop đủ rộng mới đặt cạnh nhóm bộ lọc. Các ô chọn tự xuống hàng, không ép ô tìm co lại;
// "Xóa lọc" chỉ hiện khi đang có lọc hoặc đang gõ từ khóa.
export function PublicCatalogSearch({
  value,
  onChange,
  onSubmit,
  placeholder,
  controls,
  children,
  onReset,
  canReset,
  onBrand = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  controls?: ReactNode;
  children?: ReactNode;
  onReset: () => void;
  canReset: boolean;
  // Đặt trên nền xanh của đầu trang danh mục: liên kết Xóa lọc chuyển sang màu trắng.
  onBrand?: boolean;
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <div className="space-y-3">
      <form onSubmit={submit} role="search" className="grid gap-2 xl:grid-cols-[minmax(20rem,1fr)_auto] xl:items-center">
        <label className="relative block min-w-0">
          <span className="sr-only">Từ khóa tìm kiếm</span>
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="search"
            className={`${FLAT_SEARCH_INPUT_CLASS} ${value ? "pr-24" : ""}`}
          />
          {value ? (
            <button
              type="button"
              onClick={(event) => {
                onChange("");
                event.currentTarget.parentElement?.querySelector("input")?.focus();
              }}
              aria-label="Xóa từ khóa"
              className="absolute right-12 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[var(--public-muted)] hover:bg-[var(--public-primary-soft)] focus-visible:outline-2 focus-visible:outline-[var(--public-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
          <button type="submit" aria-label="Tìm kiếm" className={FLAT_SEARCH_BUTTON_CLASS}>
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
        </label>
        {controls ? (
          <div className="grid min-w-0 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] xl:auto-cols-[minmax(11rem,14rem)] xl:grid-flow-col xl:grid-cols-none">
            {controls}
          </div>
        ) : null}
      </form>
      {children || canReset ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {children}
          {canReset ? (
            <button type="button" onClick={onReset} className={`inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-4 ${onBrand ? "text-white" : "text-[var(--public-primary)]"}`}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Xóa lọc
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function PublicPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, index) => index + 1).filter(
    (item) => item === 1 || item === totalPages || Math.abs(item - page) <= 1,
  );

  return (
    <nav aria-label="Phân trang" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      <PageButton label="Trang trước" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </PageButton>
      {pages.map((item, index) => {
        const previous = pages[index - 1];
        return (
          <span key={item} className="contents">
            {previous && item - previous > 1 ? <span className="px-1 text-[var(--public-muted)]">…</span> : null}
            <button
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? "page" : undefined}
              className={`min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold transition ${
                item === page
                  ? "border-[var(--public-primary)] bg-[var(--public-solid)] text-white"
                  : "border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] hover:border-[var(--public-primary)] hover:text-[var(--public-primary)]"
              }`}
            >
              {item}
            </button>
          </span>
        );
      })}
      <PageButton label="Trang sau" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </PageButton>
    </nav>
  );
}

function PageButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] transition hover:border-[var(--public-primary)] hover:text-[var(--public-primary)] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
