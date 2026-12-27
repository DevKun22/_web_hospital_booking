"use client";

import { MessageCircle, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CatalogHeader, RowSkeleton } from "@/components/public/catalog-parts";
import { FLAT_SEARCH_BUTTON_CLASS, FLAT_SEARCH_INPUT_CLASS } from "@/components/public/chip-styles";
import { usePublicDepartments } from "@/lib/public-lists-query";
import { NEAR_RESULTS_NOTE, shouldOfferKun, usePublicSearch, type PublicSearchType } from "@/lib/public-search-query";
import { inTypeOrder, SEARCH_TYPES, SearchResultRow, SearchTypeChips, totalOf } from "@/features/search/result-row";
import { askKun } from "@/features/search/search-results";
import { useDebouncedValue } from "@/lib/use-debounced-value";

// Bốn lối vào khi chưa nhập từ khóa.
const entryLinks = [
  { href: "/chuyen-khoa", label: "Chuyên khoa", type: "department" as const },
  { href: "/bac-si", label: "Bác sĩ", type: "doctor" as const },
  { href: "/goi-kham", label: "Gói khám", type: "package" as const },
  { href: "/hoi-dap", label: "Hỏi đáp", type: "faq" as const },
];

const normalizeType = (value: string | null): PublicSearchType => SEARCH_TYPES.find((item) => item.type === value)?.type ?? "all";

export default function SearchClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [keyword, setKeyword] = useState(searchParams.get("q") || "");
  const [type, setType] = useState<PublicSearchType>(normalizeType(searchParams.get("type")));
  const debouncedKeyword = useDebouncedValue(keyword, 350);
  const trimmedKeyword = debouncedKeyword.trim();
  const searchQuery = usePublicSearch({ q: trimmedKeyword, type, limit: 30 });
  const found = (searchQuery.data?.items ?? []).filter((item) => type === "all" || item.type === type);
  const items = type === "all" ? inTypeOrder(found) : found;
  const shouldSearch = trimmedKeyword.length >= 2;
  // Số kết quả mỗi loại cho các chip: lấy từ lượt tìm "Tất cả" (cùng khóa với lượt chính khi đang ở Tất cả nên không gọi thêm).
  const allQuery = usePublicSearch({ q: trimmedKeyword, type: "all", limit: 30 });
  const totals = allQuery.data?.totals ?? {};
  const total = totalOf(totals, type);
  const departmentsQuery = usePublicDepartments();
  // Chưa nhập từ khóa: gợi ý bằng các chuyên khoa thật đang có, không bịa từ khóa.
  const suggestions = (departmentsQuery.data || []).filter((item) => item.slug).slice(0, 8);

  // Địa chỉ đổi từ nơi khác (tìm ở thanh đầu trang, nút quay lại) thì ô tìm và kết quả theo địa chỉ mới; địa chỉ do chính trang ghi thì bỏ qua.
  const written = useRef<string | null>(null);
  const address = searchParams.toString();
  useEffect(() => {
    if (written.current === null || address === written.current) return;
    written.current = address;
    const next = new URLSearchParams(address);
    setKeyword(next.get("q") || "");
    setType(normalizeType(next.get("type")));
  }, [address]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (trimmedKeyword) next.set("q", trimmedKeyword);
    if (type !== "all") next.set("type", type);
    const queryString = next.toString();
    written.current = queryString;
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
  }, [pathname, router, trimmedKeyword, type]);

  const status = !shouldSearch
    ? "Nhập ít nhất 2 ký tự để tìm."
    : searchQuery.isFetching && !items.length
      ? "Đang tìm..."
      : !items.length
        ? `Không tìm thấy “${trimmedKeyword}”`
        : total > items.length
          ? `Đang hiện ${items.length} trên ${total} kết quả`
          : `${items.length} kết quả`;

  return (
    <main className="min-h-screen bg-[var(--public-canvas)] text-[var(--public-ink)]">
      <CatalogHeader brand current="Tìm kiếm" title="Tìm kiếm" description="Chuyên khoa, bác sĩ, gói khám, hỏi đáp và bài viết.">
        <div className="space-y-3">
          <form role="search" onSubmit={(event) => event.preventDefault()} className="max-w-xl">
            <label className="relative block">
              <span className="sr-only">Từ khóa tìm kiếm</span>
              <input
                id="site-search"
                type="search"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm chuyên khoa, bác sĩ, gói khám hoặc câu hỏi"
                autoComplete="off"
                enterKeyHint="search"
                className={FLAT_SEARCH_INPUT_CLASS}
              />
              <button type="submit" aria-label="Tìm kiếm" className={FLAT_SEARCH_BUTTON_CLASS}>
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </label>
          </form>
          {shouldSearch && allQuery.data && (total || type !== "all") ? <SearchTypeChips totals={totals} value={type} onChange={setType} /> : null}
        </div>
      </CatalogHeader>

      <section className="ui-container py-6 sm:py-8">
        <p aria-live="polite" className="mb-3 text-sm font-medium text-[var(--public-text-soft)]">{status}</p>
        {searchQuery.error instanceof Error ? <p role="alert" className="mb-3 text-sm text-[var(--public-danger)]">{searchQuery.error.message}</p> : null}
        <div>
          {items.length && searchQuery.data?.near ? <p className="mb-4 text-sm text-[var(--public-text-soft)]">{NEAR_RESULTS_NOTE}</p> : null}
          {searchQuery.isFetching && !items.length && shouldSearch ? (
            <RowSkeleton rows={4} />
          ) : items.length ? (
            <ul aria-busy={searchQuery.isFetching} className={`divide-y divide-[var(--public-divider)] rounded-lg border border-[var(--public-border)] bg-[var(--public-surface)] p-1 ${searchQuery.isFetching ? "opacity-70" : ""}`}>
              {items.map((item) => <SearchResultRow key={`${item.type}-${item.id}`} item={item} query={trimmedKeyword} />)}
            </ul>
          ) : shouldSearch ? (
            <div className="rounded-lg border border-dashed border-[var(--public-border)] p-6 text-center text-sm text-[var(--public-muted)]">
              <p>Thử từ ngắn hơn, hoặc hỏi Kun.</p>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {entryLinks.map((entry, index) => {
                  const { icon: Icon } = SEARCH_TYPES.find(({ type: kind }) => kind === entry.type)!;
                  return (
                    <li key={entry.href} style={{ "--i": index } as React.CSSProperties} className="catalog-rise">
                      <Link href={entry.href} className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4 text-center text-sm font-semibold transition hover:-translate-y-0.5 hover:border-[var(--public-primary)] hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--public-primary-soft)] text-[var(--public-primary)]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                        {entry.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {suggestions.length ? (
                <div>
                  <p className="text-sm font-medium text-[var(--public-ink)]">Xem nhanh chuyên khoa</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {suggestions.map((item) => (
                      <li key={item.id}><Link href={`/chuyen-khoa/${item.slug}`} className="inline-flex min-h-9 items-center rounded-full border border-[var(--public-border)] bg-[var(--public-surface)] px-3.5 text-sm font-medium text-[var(--public-text-soft)] hover:border-[var(--public-primary)]">{item.name}</Link></li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
          {shouldSearch && searchQuery.data && !searchQuery.isFetching && shouldOfferKun(searchQuery.data) ? (
            <button type="button" onClick={() => askKun(trimmedKeyword, () => undefined)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--public-primary-soft)] px-4 text-left text-sm font-semibold text-[var(--public-primary)]">
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              Hỏi Kun về “{trimmedKeyword}”
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}
