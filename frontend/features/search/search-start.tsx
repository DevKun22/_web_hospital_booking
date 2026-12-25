"use client";

import { Building2, History } from "lucide-react";
import { useState } from "react";
import { SEARCH_HEADING, SEARCH_ROW } from "@/features/search/search-results";
import { clearRecentSearches, readRecentSearches } from "@/features/search/recent-searches";
import { usePublicDepartments } from "@/lib/public-lists-query";

const DEPARTMENTS = 6;

// Khi chưa gõ: từ khóa vừa tìm và các chuyên khoa đang có thật, bấm là điền vào ô tìm.
export function SearchStart({ onPick }: { onPick: (keyword: string) => void }) {
  const [recent, setRecent] = useState(readRecentSearches);
  const departments = (usePublicDepartments().data ?? []).slice(0, DEPARTMENTS);
  const row = (keyword: string, Icon: typeof History) => (
    <li key={keyword}>
      <button type="button" data-search-option onClick={() => onPick(keyword)} className={SEARCH_ROW}>
        <Icon className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
        <span className="min-w-0 truncate">{keyword}</span>
      </button>
    </li>
  );
  return (
    <div className="p-2">
      {recent.length ? (
        <section aria-label="Tìm gần đây">
          <div className="flex items-center justify-between gap-2">
            <h3 className={SEARCH_HEADING}>Tìm gần đây</h3>
            <button type="button" onClick={() => { clearRecentSearches(); setRecent([]); }} className="min-h-9 px-3 text-xs font-semibold text-[var(--public-primary)]">Xóa</button>
          </div>
          <ul>{recent.map((item) => row(item, History))}</ul>
        </section>
      ) : null}
      {departments.length ? (
        <section aria-label="Chuyên khoa">
          <h3 className={SEARCH_HEADING}>Chuyên khoa</h3>
          <ul>{departments.map((item) => row(item.name, Building2))}</ul>
        </section>
      ) : null}
      {!recent.length && !departments.length ? <p className="px-3 py-4 text-sm text-[var(--public-muted)]">Nhập tên bác sĩ, chuyên khoa hoặc gói khám.</p> : null}
    </div>
  );
}
