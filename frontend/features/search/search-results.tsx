"use client";

import { Building2, ChevronRight, Loader2, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { rememberSearch } from "@/features/search/recent-searches";
import { inTypeOrder, SEARCH_ROW, SearchResultRow, SearchTypeChips, totalOf } from "@/features/search/result-row";
import { NEAR_RESULTS_NOTE, shouldOfferKun, usePublicSearch, type PublicSearchType } from "@/lib/public-search-query";
import { openPublicChatbot } from "@/lib/public-ui-events";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const PER_TYPE = 3;
const ONE_TYPE = 8;

/** Đóng khung tìm kiếm rồi mở Kun với đúng câu vừa gõ (chờ một nhịp để khung trả tiêu điểm xong). */
export function askKun(question: string, onDone: () => void) {
  onDone();
  window.setTimeout(() => openPublicChatbot(question ? { type: "ASK_QUESTION", label: question, payload: { question } } : undefined), 60);
}

// Kết quả kèm hàng lọc theo loại, dùng chung cho khung tìm kiếm ở đầu trang và ô lớn ở trang chủ.
export function SearchResults({ keyword, onDone }: { keyword: string; onDone: () => void }) {
  const term = keyword.trim();
  const debounced = useDebouncedValue(term, 220);
  const [picked, setPicked] = useState<PublicSearchType>("all");
  const all = usePublicSearch({ q: debounced, type: "all", limit: 20 });
  const totals = all.data?.totals ?? {};
  // Từ mới không còn loại đang lọc thì trở về Tất cả.
  const type = totalOf(totals, picked) ? picked : "all";
  const query = usePublicSearch({ q: debounced, type, limit: 20 });
  const waiting = term !== debounced || query.isFetching;
  // Trong lúc chờ kết quả của từ mới vẫn giữ kết quả cũ (làm mờ), để danh sách không biến mất rồi hiện lại theo từng chữ gõ.
  const found = query.data?.items ?? [];
  const items = type === "all" ? inTypeOrder(found, PER_TYPE) : found.filter((item) => item.type === type).slice(0, ONE_TYPE);
  const total = totalOf(totals, type);
  const highlight = debounced || term;
  const open = () => {
    rememberSearch(term);
    onDone();
  };

  const askKunRow = (
    <button type="button" data-search-option onClick={() => askKun(term, onDone)} className={`${SEARCH_ROW} bg-[var(--public-primary-soft)] font-medium`}>
      <MessageCircle className="h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">Hỏi Kun về “{term}”</span>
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
      <p className="sr-only" aria-live="polite">{waiting ? "Đang tìm kiếm" : `${total} kết quả`}</p>
      {waiting && !items.length ? (
        <p className="flex items-center gap-2 px-3 py-4 text-sm text-[var(--public-muted)]">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tìm kiếm...
        </p>
      ) : null}
      {items.length ? (
        <>
          <div className="overflow-hidden px-2 pb-2 pt-1"><SearchTypeChips totals={totals} value={type} onChange={setPicked} /></div>
          {query.data?.near ? <p className="px-3 pb-1 text-sm text-[var(--public-text-soft)]">{NEAR_RESULTS_NOTE}</p> : null}
          <ul className={`divide-y divide-[var(--public-divider)] transition-opacity ${waiting ? "opacity-60" : ""}`}>
            {items.map((item) => <SearchResultRow key={`${item.type}-${item.id}`} item={item} query={highlight} onOpen={open} />)}
          </ul>
          {total > items.length ? (
            <Link href={`/tim-kiem?q=${encodeURIComponent(highlight)}${type === "all" ? "" : `&type=${type}`}`} onClick={open} data-search-option className={`${SEARCH_ROW} mt-1 justify-center font-semibold text-[var(--public-primary)]`}>
              Xem tất cả {total} kết quả
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
          {!waiting && query.data && shouldOfferKun(query.data) ? <div className="pt-1">{askKunRow}</div> : null}
        </>
      ) : null}
      {!waiting && !items.length ? (
        <div>
          <p className="px-3 pt-3 text-base font-medium">Không tìm thấy “{term}”</p>
          <p className="px-3 pb-3 text-sm text-[var(--public-muted)]">Thử từ ngắn hơn, hoặc hỏi Kun.</p>
          {askKunRow}
          <Link href="/chuyen-khoa" onClick={onDone} data-search-option className={`${SEARCH_ROW} mt-1`}>
            <Building2 className="h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
            Xem các chuyên khoa
          </Link>
        </div>
      ) : null}
    </div>
  );
}
