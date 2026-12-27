"use client";

import { History, X } from "lucide-react";
import { useState } from "react";
import { ChipRow, FilterChip } from "@/components/public/catalog-parts";
import { forgetSearch, readRecentSearches } from "@/features/search/recent-searches";
import { SEARCH_ROW } from "@/features/search/result-row";
import { usePublicDepartments } from "@/lib/public-lists-query";

const DEPARTMENTS = 6;
const HEADING = "px-3 pb-1 pt-3 text-sm font-semibold text-[var(--public-muted)]";

// Khi chưa gõ: từ khóa vừa tìm và các chuyên khoa đang có thật, bấm là điền vào ô tìm.
export function SearchStart({ onPick }: { onPick: (keyword: string) => void }) {
  const [recent, setRecent] = useState(readRecentSearches);
  const departments = (usePublicDepartments().data ?? []).slice(0, DEPARTMENTS);
  return (
    <div className="p-2">
      {recent.length ? (
        <section aria-label="Tìm gần đây">
          <h3 className={HEADING}>Tìm gần đây</h3>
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
        <section aria-label="Chuyên khoa" className="overflow-hidden pb-2">
          <h3 className={HEADING}>Chuyên khoa</h3>
          <div className="px-3">
            <ChipRow label="Chuyên khoa">
              {departments.map((item) => <FilterChip key={item.id} onClick={() => onPick(item.name)}>{item.name}</FilterChip>)}
            </ChipRow>
          </div>
        </section>
      ) : null}
      {!recent.length && !departments.length ? <p className="px-3 py-4 text-sm text-[var(--public-muted)]">Nhập tên bác sĩ, chuyên khoa hoặc gói khám.</p> : null}
    </div>
  );
}
