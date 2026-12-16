"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { PublicCatalogSearch, PublicPagination } from "@/components/public/public-catalog-controls";
import { CATALOG_COPY } from "@/lib/catalog-copy";
import { CatalogHeader, CatalogStatusBar, ChatbotHint, ChipRow, FilterChip, FlatSelect } from "@/components/public/catalog-parts";
import { PublicEmptyState } from "@/components/public/public-page-layout";
import { DepartmentEntityCard } from "@/components/public/entity-cards";
import { usePublicDepartmentCatalog } from "@/lib/public-lists-query";
import { openPublicChatbot } from "@/lib/public-ui-events";
import { MEDIA_RATIO } from "@/lib/media-ratio";

const PAGE_SIZE = 8;

export function DepartmentCatalogClient() {
  const resultsRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const [searchDraft, setSearchDraft] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [available, setAvailable] = useState(searchParams.get("available") === "true");
  const [sort, setSort] = useState<"POPULAR_DESC" | "NAME_ASC">(
    searchParams.get("sort") === "NAME_ASC" ? "NAME_ASC" : "POPULAR_DESC",
  );
  const [page, setPage] = useState(() => Math.max(Number(searchParams.get("page")) || 1, 1));

  const catalogQuery = usePublicDepartmentCatalog({
    search: search || undefined,
    available: available || undefined,
    sort,
    page,
    limit: PAGE_SIZE,
  });
  const data = catalogQuery.data;
  const items = useMemo(() => data?.items || [], [data?.items]);
  const loading = catalogQuery.isLoading;
  const error = catalogQuery.error instanceof Error ? catalogQuery.error.message : "";
  const hasActiveFilters = Boolean(search || available || sort !== "POPULAR_DESC");
  const quickSymptoms = useMemo(
    () => Array.from(new Set(items.flatMap((item) => item.symptomKeywords || []))).filter(Boolean).slice(0, 5),
    [items],
  );

  const syncUrl = (next: { search?: string; available?: boolean; sort?: "POPULAR_DESC" | "NAME_ASC"; page?: number }) => {
    const params = new URLSearchParams();
    if (next.search) params.set("search", next.search);
    if (next.available) params.set("available", "true");
    if (next.sort && next.sort !== "POPULAR_DESC") params.set("sort", next.sort);
    if ((next.page || 1) > 1) params.set("page", String(next.page));
    router.replace(params.size ? `${pathname}?${params.toString()}` : pathname, { scroll: false });
  };

  const applySearch = (value = searchDraft.trim()) => {
    setSearch(value);
    setSearchDraft(value);
    setPage(1);
    syncUrl({ search: value, available, sort, page: 1 });
  };

  const reset = () => {
    setSearchDraft("");
    setSearch("");
    setAvailable(false);
    setSort("POPULAR_DESC");
    setPage(1);
    router.replace(pathname, { scroll: false });
  };

  const changeAvailable = (next: boolean) => {
    setAvailable(next);
    setPage(1);
    syncUrl({ search, available: next, sort, page: 1 });
  };

  const changeSort = (next: "POPULAR_DESC" | "NAME_ASC") => {
    setSort(next);
    setPage(1);
    syncUrl({ search, available, sort: next, page: 1 });
  };

  const changePage = (next: number) => {
    setPage(next);
    syncUrl({ search, available, sort, page: next });
    const results = resultsRef.current;
    if (!results) return;
    const statusBar = results.previousElementSibling;
    const offset = statusBar ? statusBar.getBoundingClientRect().height + (parseFloat(getComputedStyle(statusBar).top) || 0) + 12 : 12;
    window.scrollTo({
      top: Math.max(0, window.scrollY + results.getBoundingClientRect().top - offset),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <>
      <CatalogHeader brand {...CATALOG_COPY.departments}>
        <PublicCatalogSearch
          value={searchDraft}
          onChange={setSearchDraft}
          onSubmit={() => applySearch()}
          onReset={reset}
          canReset={hasActiveFilters || Boolean(searchDraft)}
          onBrand
          placeholder="Tìm chuyên khoa hoặc triệu chứng"
          controls={
            <FlatSelect label="Sắp xếp" value={sort} onChange={(next) => changeSort(next as "POPULAR_DESC" | "NAME_ASC")}>
              <option value="POPULAR_DESC">Nhiều bác sĩ, gói khám trước</option>
              <option value="NAME_ASC">Tên A–Z</option>
            </FlatSelect>
          }
        >
          <ChipRow label="Lọc nhanh">
            <FilterChip selected={available} onClick={() => changeAvailable(!available)}>Đang có lịch trống</FilterChip>
            {quickSymptoms.map((symptom) => (
              <FilterChip key={symptom} selected={search === symptom} onClick={() => applySearch(search === symptom ? "" : symptom)}>{symptom}</FilterChip>
            ))}
            <button type="button" onClick={() => openPublicChatbot()} className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-white/60 px-3.5 text-sm font-medium text-white transition hover:bg-white/15">Hỏi Kun gợi ý khoa</button>
          </ChipRow>
        </PublicCatalogSearch>

      </CatalogHeader>

      <CatalogStatusBar
        status={loading ? "Đang tải chuyên khoa..." : `${data?.pagination.total || 0} chuyên khoa`}
        chips={[
          ...(search ? [{ key: "search", label: `“${search}”`, onRemove: () => applySearch("") }] : []),
          ...(available ? [{ key: "available", label: "Đang có lịch trống", onRemove: () => changeAvailable(false) }] : []),
        ]}
        onReset={reset}
      />

      <section ref={resultsRef} id="department-results" className="ui-container py-6 sm:py-8" aria-busy={catalogQuery.isFetching}>
        {error ? <p className="mb-4 rounded-lg border border-[var(--public-danger)] bg-[var(--public-danger-soft)] px-3 py-2.5 text-sm text-[var(--public-danger)]" role="alert">{error}</p> : null}
        {loading ? (
          <CardSkeleton />
        ) : items.length ? (
          <ul aria-busy={catalogQuery.isFetching} className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${catalogQuery.isFetching ? "opacity-70" : ""}`}>
            {items.map((department, index) => <li key={department.id} style={{ "--i": index } as React.CSSProperties} className="catalog-rise"><DepartmentEntityCard department={department} /></li>)}
          </ul>
        ) : (
          <PublicEmptyState>Không tìm thấy chuyên khoa phù hợp. Thử tên khác hoặc mô tả triệu chứng ngắn hơn.</PublicEmptyState>
        )}
        <PublicPagination page={data?.pagination.page || page} totalPages={data?.pagination.totalPages || 0} onPageChange={changePage} />
        <ChatbotHint>Chưa biết triệu chứng của bạn thuộc khoa nào?</ChatbotHint>
      </section>
    </>
  );
}

function CardSkeleton() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <li key={index} className="overflow-hidden rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)]">
          <span className={`skeleton-shimmer block ${MEDIA_RATIO.wide} w-full`} />
          <span className="block space-y-2 p-4">
            <span className="skeleton-shimmer block h-5 w-1/2 rounded" />
            <span className="skeleton-shimmer block h-4 w-4/5 rounded" />
            <span className="skeleton-shimmer block h-4 w-1/3 rounded" />
          </span>
        </li>
      ))}
    </ul>
  );
}
