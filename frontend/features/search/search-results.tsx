"use client";

import { BookOpen, Building2, ChevronRight, CircleHelp, Loader2, MessageCircle, PackageCheck, Stethoscope, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { HighlightText } from "@/components/public/search-highlight";
import { rememberSearch } from "@/features/search/recent-searches";
import { formatOptionalCurrency } from "@/lib/format";
import { NEAR_RESULTS_NOTE, shouldOfferKun, usePublicSearch, type PublicSearchItem } from "@/lib/public-search-query";
import { openPublicChatbot } from "@/lib/public-ui-events";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const GROUPS: { type: PublicSearchItem["type"]; label: string; icon: LucideIcon }[] = [
  { type: "department", label: "Chuyên khoa", icon: Building2 },
  { type: "doctor", label: "Bác sĩ", icon: Stethoscope },
  { type: "package", label: "Gói khám", icon: PackageCheck },
  { type: "faq", label: "Hỏi đáp", icon: CircleHelp },
  { type: "article", label: "Bài viết", icon: BookOpen },
];
const PER_GROUP = 4;

export const SEARCH_ROW = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-[var(--public-ink)] outline-none hover:bg-[var(--public-primary-soft)] focus-visible:bg-[var(--public-primary-soft)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--public-primary)]";
export const SEARCH_HEADING = "px-3 pb-1 pt-3 text-xs font-semibold text-[var(--public-muted)]";

/** Đóng khung tìm kiếm rồi mở Kun với đúng câu vừa gõ (chờ một nhịp để khung trả tiêu điểm xong). */
export function askKun(question: string, onDone: () => void) {
  onDone();
  window.setTimeout(() => openPublicChatbot(question ? { type: "ASK_QUESTION", label: question, payload: { question } } : undefined), 60);
}

// Kết quả nhóm theo loại, dùng chung cho khung tìm kiếm ở đầu trang và ô lớn ở trang chủ.
export function SearchResults({ keyword, onDone }: { keyword: string; onDone: () => void }) {
  const term = keyword.trim();
  const debounced = useDebouncedValue(term, 220);
  const query = usePublicSearch({ q: debounced, type: "all", limit: 20 });
  const waiting = term !== debounced || query.isFetching;
  // Trong lúc chờ kết quả của từ mới vẫn giữ kết quả cũ (làm mờ), để danh sách không biến mất rồi hiện lại theo từng chữ gõ.
  const items = query.data?.items ?? [];
  const highlight = debounced || term;
  const open = () => {
    rememberSearch(term);
    onDone();
  };

  const askKunRow = (
    <button type="button" data-search-option onClick={() => askKun(term, onDone)} className={`${SEARCH_ROW} bg-[var(--public-primary-soft)]`}>
      <MessageCircle className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">Hỏi Kun về “{term}”</span><span className="block text-xs text-[var(--public-muted)]">Gợi ý chuyên khoa để tham khảo</span></span>
    </button>
  );

  if (query.isError) {
    return (
      <div className="px-4 py-6 text-center">
        <p className="font-semibold text-[var(--public-ink)]">Chưa thể tải kết quả</p>
        <button type="button" data-search-option onClick={() => void query.refetch()} className="public-button-secondary mt-3 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold">Thử lại</button>
      </div>
    );
  }

  return (
    <div className="p-2" aria-busy={waiting}>
      <p className="sr-only" aria-live="polite">{waiting ? "Đang tìm kiếm" : `${items.length} kết quả`}</p>
      {waiting && !items.length ? (
        <p className="flex items-center gap-2 px-3 py-4 text-sm text-[var(--public-muted)]">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tìm kiếm...
        </p>
      ) : null}
      {items.length && query.data?.near ? <p className="px-3 pt-2 text-sm text-[var(--public-text-soft)]">{NEAR_RESULTS_NOTE}</p> : null}
      <div className={waiting ? "opacity-60 transition-opacity" : "transition-opacity"}>
      {GROUPS.map((group) => {
        const rows = items.filter((item) => item.type === group.type).slice(0, PER_GROUP);
        if (!rows.length) return null;
        const Icon = group.icon;
        const total = query.data?.totals?.[group.type] ?? rows.length;
        return (
          <section key={group.type} aria-label={group.label}>
            <h3 className={SEARCH_HEADING}>{group.label}</h3>
            <ul>
              {rows.map((item) => (
                <li key={item.id}>
                  <Link href={item.url} onClick={open} data-search-option className={SEARCH_ROW}>
                    <Icon className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium"><HighlightText text={item.title} query={highlight} /></span>
                      {item.departmentName || item.description ? (
                        <span className="block truncate text-xs text-[var(--public-muted)]"><HighlightText text={item.departmentName || item.description || ""} query={highlight} /></span>
                      ) : null}
                    </span>
                    {item.price ? <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--public-primary-dark)]">{formatOptionalCurrency(item.price)}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
            {total > rows.length ? (
              <Link href={`/tim-kiem?q=${encodeURIComponent(highlight)}&type=${group.type}`} onClick={open} data-search-option className={`${SEARCH_ROW} font-semibold text-[var(--public-primary)]`}>
                Xem cả {total} kết quả {group.label.toLowerCase()}
              </Link>
            ) : null}
          </section>
        );
      })}
      </div>
      {!waiting && !items.length ? (
        <div>
          <p className="px-3 py-3 text-sm text-[var(--public-text-soft)]">Chưa có kết quả trùng với “{term}”.</p>
          {askKunRow}
          <Link href="/chuyen-khoa" onClick={onDone} data-search-option className={SEARCH_ROW}>
            <Building2 className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
            Xem tất cả chuyên khoa
          </Link>
        </div>
      ) : null}
      {!waiting && items.length && query.data && shouldOfferKun(query.data) ? askKunRow : null}
      {items.length ? (
        <Link href={`/tim-kiem?q=${encodeURIComponent(highlight)}`} onClick={open} data-search-option className={`${SEARCH_ROW} mt-1 justify-center font-semibold text-[var(--public-primary)]`}>
          Xem toàn bộ kết quả
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
