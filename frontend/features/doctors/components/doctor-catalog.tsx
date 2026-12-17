"use client";

import { useMemo, useRef } from "react";
import { scrollToCatalogResults } from "@/lib/catalog-navigation";
import { CatalogHeader, CatalogStatusBar, ChatbotHint } from "@/components/public/catalog-parts";
import { PublicEmptyState } from "@/components/public/public-page-layout";
import { DoctorEntityCard } from "@/components/public/entity-cards";
import { PublicPagination } from "@/components/public/public-catalog-controls";
import { CATALOG_COPY } from "@/lib/catalog-copy";
import { getVietnamDateInput } from "@/lib/date";
import { DoctorFilterBar } from "@/features/doctors/components/doctor-filter-bar";
import { PAGE_SIZE } from "@/features/doctors/filters";
import { useDoctorFilters } from "@/features/doctors/use-doctor-filters";
import { usePublicDepartments, usePublicDoctorCatalog } from "@/lib/public-lists-query";

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "");

export function DoctorCatalog() {
  const resultsRef = useRef<HTMLElement>(null);
  const today = getVietnamDateInput();
  const state = useDoctorFilters();
  const { filters, setPage, reset, update, setSearchInput } = state;

  const departmentsQuery = usePublicDepartments();
  const doctorsQuery = usePublicDoctorCatalog({
    search: filters.search || undefined,
    departmentId: filters.departmentId || undefined,
    minExperience: filters.minExperience ? Number(filters.minExperience) : undefined,
    availableToday: filters.availableToday || undefined,
    sort: filters.sort,
    page: filters.page,
    limit: PAGE_SIZE,
  });

  const departments = useMemo(() => departmentsQuery.data || [], [departmentsQuery.data]);
  const doctors = doctorsQuery.data?.items || [];
  const pagination = doctorsQuery.data?.pagination;
  const loading = doctorsQuery.isLoading;
  const refreshing = doctorsQuery.isFetching && !loading;
  const stale = doctorsQuery.isPlaceholderData || (doctorsQuery.isError && Boolean(doctorsQuery.data));
  const invalidPage = Boolean(pagination && !stale && pagination.total > 0 && filters.page > pagination.totalPages);
  const selectedDepartment = departments.find((item) => item.id === filters.departmentId);

  const changePage = (page: number) => {
    setPage(page);
    scrollToCatalogResults(resultsRef.current);
  };

  return (
    <>
      <CatalogHeader brand {...CATALOG_COPY.doctors}>
        <DoctorFilterBar state={state} departments={departments} />
      </CatalogHeader>

      <CatalogStatusBar
        status={loading ? "Đang tải bác sĩ..." : doctorsQuery.isError ? "Chưa cập nhật được bác sĩ" : stale ? "Đang cập nhật bác sĩ..." : `${pagination?.total || 0} bác sĩ${refreshing ? " · Đang cập nhật" : ""}`}
        chips={[
          ...(filters.search ? [{ key: "search", label: `“${filters.search}”`, onRemove: () => setSearchInput("") }] : []),
          ...(selectedDepartment ? [{ key: "department", label: selectedDepartment.name, onRemove: () => update({ departmentId: "" }) }] : []),
          ...(filters.minExperience ? [{ key: "experience", label: `Từ ${filters.minExperience} năm`, onRemove: () => update({ minExperience: "" }) }] : []),
          ...(filters.availableToday ? [{ key: "today", label: "Có lịch hôm nay", onRemove: () => update({ availableToday: false }) }] : []),
        ]}
        onReset={reset}
      />

      <section ref={resultsRef} className="ui-container py-6 sm:py-8" aria-busy={loading || refreshing}>
        {messageOf(departmentsQuery.error) || messageOf(doctorsQuery.error) ? (
          <div className="ui-status-danger mb-4 rounded-xl border px-4 py-3 text-sm" role="alert">
            {messageOf(departmentsQuery.error) || messageOf(doctorsQuery.error)}
            <button type="button" onClick={() => { if (departmentsQuery.isError) void departmentsQuery.refetch(); if (doctorsQuery.isError) void doctorsQuery.refetch(); }} className="ml-3 min-h-11 font-semibold underline">Thử lại</button>
          </div>
        ) : null}
        <div id="doctor-results" aria-busy={refreshing} inert={stale}>
          {loading ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
              {Array.from({ length: 8 }).map((_, index) => <li key={index}><span className="skeleton-shimmer block h-72 rounded-2xl" /></li>)}
            </ul>
          ) : doctors.length ? (
            <ul aria-busy={refreshing} className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${refreshing ? "opacity-70" : ""}`}>
              {doctors.map((doctor, index) => <li key={doctor.id} style={{ "--i": index } as React.CSSProperties} className="catalog-rise"><DoctorEntityCard doctor={doctor} today={today} /></li>)}
            </ul>
          ) : invalidPage ? (
            <PublicEmptyState>Trang này không còn kết quả. <button type="button" onClick={() => changePage(1)} className="min-h-11 font-semibold underline">Về trang đầu</button></PublicEmptyState>
          ) : !doctorsQuery.isError ? (
            <PublicEmptyState>Chưa tìm thấy bác sĩ phù hợp. Thử từ khóa hoặc chuyên khoa khác.</PublicEmptyState>
          ) : null}
        </div>
        {pagination ? <PublicPagination page={pagination.page} totalPages={pagination.totalPages} onPageChange={changePage} /> : null}
        <ChatbotHint>Chưa rõ nên chọn bác sĩ hay chuyên khoa nào?</ChatbotHint>
      </section>

    </>
  );
}
