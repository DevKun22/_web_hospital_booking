import { Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { INPUT_CLASS } from "@/features/booking/components/step-frame";
import { usePublicPresentationPolicy } from "@/lib/public-presentation-policy-client";
import { matchesSearch, showMoreLabel, shownLabel, visibleCount } from "@/lib/show-more";

type ChoiceListProps<T> = {
  label: string;
  noun: string;
  items: T[];
  selectedId: string;
  searchText: (item: T) => string;
  emptyText: string;
  children: (item: T) => ReactNode;
};

/** Danh sách chọn một (bác sĩ, gói khám): hiện từng đợt, dài hơn một đợt thì có ô tìm. Đổi danh sách thì đặt `key` mới để bắt đầu lại. */
export function ChoiceList<T extends { id: string }>({ label, noun, items, selectedId, searchText, emptyText, children }: ChoiceListProps<T>) {
  const { listPageSize } = usePublicPresentationPolicy();
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState(0);
  const matches = query.trim() ? items.filter((item) => matchesSearch(searchText(item), query)) : items;
  const shown = visibleCount(matches.length, listPageSize, opened, matches.findIndex((item) => item.id === selectedId));
  const remaining = matches.length - shown;

  return (
    <>
      {items.length > listPageSize ? (
        <div className="relative mt-1.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--public-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            aria-label={`Tìm ${noun}`}
            placeholder={`Tìm ${noun}`}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpened(0);
            }}
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
      ) : null}
      {matches.length ? (
        <p className="mt-1.5 text-xs text-[var(--public-muted)]" aria-live="polite">{shownLabel(shown, matches.length, noun)}</p>
      ) : null}
      <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--public-border)]" role="radiogroup" aria-label={label}>
        {matches.length ? (
          matches.slice(0, shown).map(children)
        ) : (
          <p className="px-3 py-4 text-sm text-[var(--public-muted)]">{items.length ? `Không tìm thấy ${noun} phù hợp. Thử từ khóa khác.` : emptyText}</p>
        )}
      </div>
      {remaining > 0 ? (
        <button
          type="button"
          onClick={() => setOpened(shown + listPageSize)}
          className="mt-2 min-h-11 w-full rounded-lg border border-[var(--public-primary)] px-4 text-sm font-semibold text-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]"
        >
          {showMoreLabel(remaining, listPageSize, noun)}
        </button>
      ) : null}
    </>
  );
}
