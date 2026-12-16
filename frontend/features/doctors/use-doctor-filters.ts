"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  defaultDoctorFilters,
  doctorFiltersToUrl,
  hasActiveDoctorFilters,
  parseDoctorFilters,
  type DoctorFilters,
} from "@/features/doctors/filters";

const SEARCH_DEBOUNCE_MS = 250;

// Bộ lọc danh mục bác sĩ: khởi tạo từ địa chỉ trang, ghi ngược lại địa chỉ khi đổi (không thêm lịch sử),
// ô tìm kiếm chờ 250ms sau lần gõ cuối mới áp dụng, nhấn Tìm kiếm thì áp dụng ngay.
export function useDoctorFilters() {
  const params = useSearchParams();
  const query = params.toString();
  const filters = useMemo(() => parseDoctorFilters(new URLSearchParams(query)), [query]);
  const [searchInput, setSearchInput] = useState(filters.search);
  const [lastSearch, setLastSearch] = useState(filters.search);
  if (lastSearch !== filters.search) {
    setLastSearch(filters.search);
    setSearchInput(filters.search);
  }

  const commit = useCallback((patch: Partial<DoctorFilters>) => {
    const current = new URLSearchParams(window.location.search);
    window.history.replaceState(null, "", doctorFiltersToUrl({ ...parseDoctorFilters(current), ...patch }, current));
  }, []);

  useEffect(() => {
    if (searchInput.trim() === filters.search) return;
    const id = window.setTimeout(() => commit({ search: searchInput.trim(), page: 1 }), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(id);
  }, [searchInput, filters.search, commit]);

  // Đổi bất kỳ điều kiện nào thì quay về trang 1.
  const update = useCallback(
    (patch: Partial<Omit<DoctorFilters, "page" | "search">>) => commit({ ...patch, page: 1 }),
    [commit],
  );
  const submitSearch = useCallback(() => commit({ search: searchInput.trim(), page: 1 }), [searchInput, commit]);
  const setPage = useCallback((page: number) => commit({ page }), [commit]);
  const reset = useCallback(() => {
    setSearchInput("");
    commit(defaultDoctorFilters);
  }, [commit]);

  return {
    filters,
    searchInput,
    setSearchInput,
    update,
    submitSearch,
    setPage,
    reset,
    hasActiveFilters: hasActiveDoctorFilters({ ...filters, search: searchInput || filters.search }),
  };
}
