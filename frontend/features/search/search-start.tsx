"use client";

import { ChevronRight, History, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { KunAvatar } from "@/components/chatbot/kun-avatar";
import { TopicMark } from "@/components/public/topic-mark";
import { clearSearches, forgetSearch, readRecentSearches } from "@/features/search/recent-searches";
import { SEARCH_ROW } from "@/features/search/result-row";
import { askKun } from "@/features/search/search-results";
import { departmentSigns } from "@/lib/department-signs";
import { usePublicDepartmentCatalog } from "@/lib/public-lists-query";

const DEPARTMENTS = 6;
const ACTION = "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[var(--public-primary)] hover:underline";

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between pl-3">
      <h3 className="text-sm font-semibold text-[var(--public-muted)]">{title}</h3>
      {children}
    </div>
  );
}

// Khi chưa gõ: từ khóa vừa tìm (bấm là tìm lại), chuyên khoa đang có (bấm là mở) và lối hỏi Kun.
export function SearchStart({ onPick, onDone }: { onPick: (keyword: string) => void; onDone: () => void }) {
  const [recent, setRecent] = useState(readRecentSearches);
  // Cùng thứ tự với trang Chuyên khoa: khoa có nhiều bác sĩ nhận lịch đứng trước.
  const departments = usePublicDepartmentCatalog({ limit: DEPARTMENTS }).data?.items ?? [];
  return (
    <div className="p-2">
      {recent.length ? (
        <section aria-label="Tìm gần đây">
          <Heading title="Tìm gần đây">
            <button type="button" onClick={() => setRecent(clearSearches())} className={ACTION}>Xóa hết</button>
          </Heading>
          <ul>
            {recent.map((item) => (
              <li key={item} className="flex items-center">
                <button type="button" data-search-option onClick={() => onPick(item)} className={`${SEARCH_ROW} min-w-0 flex-1`}>
                  <History className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                  <span className="min-w-0 truncate">{item}</span>
                </button>
                <button type="button" onClick={() => setRecent(forgetSearch(item))} aria-label={`Xóa “${item}” khỏi tìm gần đây`} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)]">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {departments.length ? (
        <section aria-label="Chuyên khoa" className="pb-2">
          <Heading title="Chuyên khoa">
            <Link prefetch={false} href="/chuyen-khoa" onClick={onDone} className={ACTION}>Xem tất cả</Link>
          </Heading>
          <ul className="grid sm:grid-cols-2">
            {departments.map((item) => (
              <li key={item.id}>
                <Link prefetch={false} href={`/chuyen-khoa/${item.slug}`} onClick={onDone} data-search-option className={SEARCH_ROW}>
                  <span className="h-9 w-9 shrink-0"><TopicMark topic={item.name} kind="package" iconClassName="h-5 w-5" className="rounded-lg" /></span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{item.name}</span>
                    <span className="block truncate text-xs text-[var(--public-muted)]">{departmentSigns(item)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <button type="button" data-search-option onClick={() => askKun("", onDone)} className={`${SEARCH_ROW} mt-1 bg-[var(--public-primary-soft)] font-medium`}>
        <span aria-hidden="true" className="shrink-0"><KunAvatar size={32} /></span>
        <span className="min-w-0 flex-1">
          Chưa biết khám khoa nào? Hỏi Kun
          <span className="block text-xs font-normal text-[var(--public-text-soft)]">Mô tả dấu hiệu, Kun gợi ý khoa phù hợp</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );
}
