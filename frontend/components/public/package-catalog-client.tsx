"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { positivePage, scrollToCatalogResults } from "@/lib/catalog-navigation";
import { PublicCatalogSearch, PublicPagination } from "@/components/public/public-catalog-controls";
import { CATALOG_COPY } from "@/lib/catalog-copy";
import { CatalogHeader, CatalogStatusBar, ChatbotHint, ChipRow, FilterChip, FlatSelect } from "@/components/public/catalog-parts";
import { PublicEmptyState } from "@/components/public/public-page-layout";
import { usePublicPackageCatalog } from "@/lib/public-lists-query";
import { PackageEntityCard } from "@/components/public/entity-cards";

import { formatCurrency } from "@/lib/format";
const PAGE_SIZE = 9;
type PackageKind = "ALL" | "POPULAR" | "BHYT";
type PackageSort = "POPULAR_DESC" | "PRICE_ASC" | "PRICE_DESC" | "NAME_ASC";


export function PackageCatalogClient() {
  const resultsRef = useRef<HTMLElement>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const [searchDraft, setSearchDraft] = useState(initialSearch);
  const [lastSearch, setLastSearch] = useState(initialSearch);
  if (lastSearch !== initialSearch) { setLastSearch(initialSearch); setSearchDraft(initialSearch); }
  const search = initialSearch;
  const kind = normalizeKind(searchParams.get("loai"));
  const departmentId = searchParams.get("chuyen-khoa") || "";
  const sort = normalizeSort(searchParams.get("sap-xep"));
  const page = positivePage(searchParams.get("trang"));

  const catalogQuery = usePublicPackageCatalog({
    search: search || undefined,
    departmentId: departmentId || undefined,
    isPopular: kind === "POPULAR" ? true : undefined,
    isBHYTSupport: kind === "BHYT" ? true : undefined,
    sort,
    page,
    limit: PAGE_SIZE,
  });
  const data = catalogQuery.data;
  const items = useMemo(() => data?.items || [], [data?.items]);
  const loading = catalogQuery.isLoading;
  const error = catalogQuery.error instanceof Error ? catalogQuery.error.message : "";
  const stale = catalogQuery.isPlaceholderData || (catalogQuery.isError && Boolean(data));
  const invalidPage = Boolean(data && !stale && data.pagination.total > 0 && page > data.pagination.totalPages);
  const hasActiveFilters = Boolean(search || departmentId || kind !== "ALL" || sort !== "POPULAR_DESC");

  const syncUrl = (next: {
    search?: string;
    kind?: PackageKind;
    departmentId?: string;
    sort?: PackageSort;
    page?: number;
  }) => {
    const params = new URLSearchParams(window.location.search);
    const values = { search: next.search, loai: next.kind, "chuyen-khoa": next.departmentId, "sap-xep": next.sort, trang: next.page };
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) continue;
      if (!value || (key === "loai" && value === "ALL") || (key === "sap-xep" && value === "POPULAR_DESC") || (key === "trang" && value === 1)) params.delete(key);
      else params.set(key, String(value));
    }
    window.history.replaceState(null, "", params.size ? `${pathname}?${params.toString()}` : pathname);
  };

  const applySearch = (value = searchDraft.trim()) => {
    setSearchDraft(value);
    syncUrl({ search: value, page: 1 });
  };

  const changeKind = (next: PackageKind) => {
    syncUrl({ kind: next, page: 1 });
  };

  const changeDepartment = (next: string) => {
    syncUrl({ departmentId: next, page: 1 });
  };

  const changeSort = (next: PackageSort) => {
    syncUrl({ sort: next, page: 1 });
  };

  const changePage = (next: number) => {
    syncUrl({ page: next });
    scrollToCatalogResults(resultsRef.current);
  };

  const reset = () => {
    setSearchDraft("");
    syncUrl({ search: "", kind: "ALL", departmentId: "", sort: "POPULAR_DESC", page: 1 });
  };

  return (
    <>
      <CatalogHeader brand {...CATALOG_COPY.packages}>
        <PublicCatalogSearch
          value={searchDraft}
          onChange={setSearchDraft}
          onSubmit={() => applySearch()}
          onReset={reset}
          onBrand
          canReset={hasActiveFilters || Boolean(searchDraft)}
          placeholder="Tìm gói khám hoặc hạng mục"
          controls={
            <>
              <FlatSelect label="Chuyên khoa" value={departmentId} onChange={changeDepartment}>
                <option value="">Tất cả chuyên khoa</option>
                {(data?.filters.departments || []).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </FlatSelect>
              <FlatSelect label="Sắp xếp" value={sort} onChange={(next) => changeSort(next as PackageSort)}>
                <option value="POPULAR_DESC">Gói nổi bật trước</option>
                <option value="PRICE_ASC">Giá thấp đến cao</option>
                <option value="PRICE_DESC">Giá cao đến thấp</option>
                <option value="NAME_ASC">Tên A–Z</option>
              </FlatSelect>
            </>
          }
        >
          <ChipRow label="Loại gói">
            <FilterChip selected={kind === "ALL"} onClick={() => changeKind("ALL")}>Tất cả</FilterChip>
            <FilterChip selected={kind === "POPULAR"} onClick={() => changeKind("POPULAR")}>Gói nổi bật</FilterChip>
            <FilterChip selected={kind === "BHYT"} onClick={() => changeKind("BHYT")}>Hỗ trợ BHYT</FilterChip>
          </ChipRow>
        </PublicCatalogSearch>

      </CatalogHeader>

      <CatalogStatusBar
        status={loading ? "Đang tải gói khám..." : error ? "Chưa cập nhật được gói khám" : stale ? "Đang cập nhật gói khám..." : `${data?.pagination.total || 0} gói khám`}
        chips={[
          ...(search ? [{ key: "search", label: `“${search}”`, onRemove: () => applySearch("") }] : []),
          ...(departmentId ? [{ key: "department", label: data?.filters.departments.find((department) => department.id === departmentId)?.name || "Chuyên khoa", onRemove: () => changeDepartment("") }] : []),
          ...(kind !== "ALL" ? [{ key: "kind", label: kind === "POPULAR" ? "Gói nổi bật" : "Hỗ trợ BHYT", onRemove: () => changeKind("ALL") }] : []),
        ]}
        onReset={reset}
      />

      <section ref={resultsRef} id="package-results" className="ui-container py-6 sm:py-8" aria-busy={catalogQuery.isFetching}>
        {error ? <div className="mb-4 rounded-lg border border-[var(--public-danger)] px-3 py-2.5 text-sm" role="alert">{error}<button type="button" onClick={() => void catalogQuery.refetch()} className="ml-3 min-h-11 font-semibold underline">Thử lại</button></div> : null}
        {data?.summary.packageCount ? <p className="mb-3 text-sm text-[var(--public-muted)]">Khoảng giá toàn danh mục: {formatCurrency(data.summary.minPrice)} đến {formatCurrency(data.summary.maxPrice)}</p> : null}
        {loading ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
            {Array.from({ length: PAGE_SIZE }).map((_, index) => <li key={index}><span className="skeleton-shimmer block h-80 rounded-2xl" /></li>)}
          </ul>
        ) : items.length ? (
          <ul inert={stale} aria-busy={catalogQuery.isFetching} className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${stale ? "opacity-70" : ""}`}>
            {items.map((item, index) => <li key={item.id} style={{ "--i": index } as React.CSSProperties} className="catalog-rise"><PackageEntityCard item={item} /></li>)}
          </ul>
        ) : invalidPage ? (
          <PublicEmptyState>Trang này không còn kết quả. <button type="button" onClick={() => changePage(1)} className="min-h-11 font-semibold underline">Về trang đầu</button></PublicEmptyState>
        ) : !error ? (
          <PublicEmptyState>Không tìm thấy gói khám phù hợp. Thử từ khóa ngắn hơn hoặc bỏ bớt bộ lọc.</PublicEmptyState>
        ) : null}
        <PublicPagination page={data?.pagination.page || page} totalPages={data?.pagination.totalPages || 0} onPageChange={changePage} />
        <ChatbotHint>Chưa biết nên chọn gói nào?</ChatbotHint>
      </section>
    </>
  );
}

function normalizeKind(value: string | null): PackageKind {
  return value === "POPULAR" || value === "BHYT" ? value : "ALL";
}

function normalizeSort(value: string | null): PackageSort {
  return value === "PRICE_ASC" || value === "PRICE_DESC" || value === "NAME_ASC" ? value : "POPULAR_DESC";
}
