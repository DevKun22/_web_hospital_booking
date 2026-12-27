"use client";

import { BookOpen, Building2, CircleHelp, PackageCheck, Stethoscope, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { ChipRow, FilterChip } from "@/components/public/catalog-parts";
import { entityInitials } from "@/components/public/entity-mark";
import { HighlightText } from "@/components/public/search-highlight";
import { formatOptionalCurrency } from "@/lib/format";
import type { PublicSearchItem, PublicSearchResponse, PublicSearchType } from "@/lib/public-search-query";

/** Loại kết quả theo thứ tự hiện. Khung tìm kiếm, trang kết quả và app dùng cùng tên gọi, cùng thứ tự. */
export const SEARCH_TYPES: { type: PublicSearchItem["type"]; label: string; icon: LucideIcon }[] = [
  { type: "department", label: "Chuyên khoa", icon: Building2 },
  { type: "doctor", label: "Bác sĩ", icon: Stethoscope },
  { type: "package", label: "Gói khám", icon: PackageCheck },
  { type: "faq", label: "Hỏi đáp", icon: CircleHelp },
  { type: "article", label: "Bài viết", icon: BookOpen },
];

export const SEARCH_ROW = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-[var(--public-ink)] outline-none hover:bg-[var(--public-primary-soft)] focus-visible:bg-[var(--public-primary-soft)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--public-primary)]";
const BADGE = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--public-primary-soft)] text-sm font-semibold text-[var(--public-primary)]";

type Totals = NonNullable<PublicSearchResponse["totals"]>;
export const totalOf = (totals: Totals, type: PublicSearchType) =>
  type === "all" ? Object.values(totals).reduce((sum, count) => sum + count, 0) : (totals[type] ?? 0);

/** Kết quả đã xếp theo thứ tự loại; `perType` giới hạn số dòng mỗi loại khi xem chung. */
export const inTypeOrder = (items: PublicSearchItem[], perType = Infinity) =>
  SEARCH_TYPES.flatMap(({ type }) => items.filter((item) => item.type === type).slice(0, perType));

/** Hàng lọc theo loại kèm số kết quả; loại không có kết quả thì không hiện. */
export function SearchTypeChips({ totals, value, onChange }: { totals: Totals; value: PublicSearchType; onChange: (type: PublicSearchType) => void }) {
  const chip = (type: PublicSearchType, label: string) => (
    <FilterChip key={type} selected={value === type} onClick={() => onChange(type)}>{label} {totalOf(totals, type)}</FilterChip>
  );
  return (
    <ChipRow label="Loại kết quả">
      {chip("all", "Tất cả")}
      {SEARCH_TYPES.filter(({ type }) => totals[type] || type === value).map(({ type, label }) => chip(type, label))}
    </ChipRow>
  );
}

/** Một dòng kết quả: dấu nhận diện, tên, loại kèm khoa hoặc mô tả ngắn, giá bên phải. */
export function SearchResultRow({ item, query, onOpen }: { item: PublicSearchItem; query: string; onOpen?: () => void }) {
  const { label, icon: Icon } = SEARCH_TYPES.find(({ type }) => type === item.type)!;
  // Bác sĩ cần biết khám khoa nào; đoạn giới thiệu dài không giúp chọn.
  const detail = item.type === "doctor" ? item.departmentName : item.description;
  return (
    <li>
      <Link href={item.url} onClick={onOpen} data-search-option className={SEARCH_ROW}>
        <span aria-hidden="true" className={BADGE}>{item.type === "doctor" ? entityInitials(item.title) : <Icon className="h-5 w-5" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium"><HighlightText text={item.title} query={query} /></span>
          <span className="block truncate text-sm text-[var(--public-muted)]">{label}{detail ? <> · <HighlightText text={detail} query={query} /></> : null}</span>
        </span>
        {item.price ? <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--public-primary-dark)]">{formatOptionalCurrency(item.price)}</span> : null}
      </Link>
    </li>
  );
}
