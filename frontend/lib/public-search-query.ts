"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

export type PublicSearchType =
  | "all"
  | "department"
  | "doctor"
  | "package"
  | "faq"
  | "article";

export type PublicSearchFilters = {
  q?: string;
  type?: PublicSearchType;
  limit?: number;
};

export type PublicSearchItem = {
  id: string;
  type: Exclude<PublicSearchType, "all">;
  title: string;
  description?: string | null;
  url: string;
  image?: string | null;
  departmentName?: string | null;
  price?: number | null;
  score?: number;
  source: "postgres";
};

export type PublicSearchResponse = {
  items: PublicSearchItem[];
  /** Tổng số mục khớp của từng loại, kể cả phần chưa hiện. */
  totals?: Partial<Record<PublicSearchItem["type"], number>>;
  /** Không mục nào chứa đủ mọi từ, đây là các mục khớp nhiều từ nhất. */
  near?: boolean;
  source: "empty" | "postgres";
};

export const NEAR_RESULTS_NOTE = "Không có mục khớp đủ, đây là các mục gần nhất.";
const FEW_RESULTS = 3;

/** Kết quả ít hoặc chưa khớp đủ thì mời hỏi Kun tiếp, để một từ khóa hẹp không dẫn người dùng tới một nơi duy nhất. */
export const shouldOfferKun = (response: PublicSearchResponse) =>
  Boolean(response.near) || Object.values(response.totals ?? {}).reduce((sum, total) => sum + total, 0) <= FEW_RESULTS;

export const fetchPublicSearch = (filters: PublicSearchFilters) =>
  apiRequest<PublicSearchResponse>("/search", {
    query: {
      q: filters.q?.trim(),
      type: filters.type || "all",
      limit: filters.limit,
    },
  });

export function usePublicSearch(filters: PublicSearchFilters) {
  const normalizedFilters = {
    ...filters,
    q: filters.q?.trim() || "",
    type: filters.type || "all",
  };

  return useQuery({
    queryKey: queryKeys.publicSearch(normalizedFilters),
    queryFn: () => fetchPublicSearch(normalizedFilters),
    enabled: normalizedFilters.q.length >= 2,
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    placeholderData: (previousData) => previousData,
    refetchOnWindowFocus: false,
  });
}
