"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type {
  ChatbotLogList,
  ChatbotReviewView,
  ChatbotSessionDetail,
  ChatbotSettings,
} from "@/lib/types";

export type DashboardChatbotLogFilters = {
  view?: ChatbotReviewView;
  search?: string;
  page?: number;
  limit?: number;
};

export const fetchDashboardChatbotSettings = () =>
  apiRequest<ChatbotSettings>("/dashboard/chatbot/settings");

export const fetchDashboardChatbotSession = (id: string) =>
  apiRequest<ChatbotSessionDetail>(`/dashboard/chatbot/sessions/${id}`);

export const fetchDashboardChatbotLogs = (
  filters: DashboardChatbotLogFilters,
) =>
  apiRequest<ChatbotLogList>("/dashboard/chatbot/logs", {
    query: filters,
  });

export function useDashboardChatbotSettings(enabled = true) {
  return useQuery({
    queryKey: queryKeys.dashboardChatbotSettings,
    queryFn: fetchDashboardChatbotSettings,
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

export function useDashboardChatbotSession(id?: string) {
  return useQuery({
    queryKey: queryKeys.dashboardChatbotSession(id),
    queryFn: () => fetchDashboardChatbotSession(id || ""),
    enabled: Boolean(id),
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}

export function useDashboardChatbotLogs(
  filters: DashboardChatbotLogFilters,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.dashboardChatbotLogs(filters),
    queryFn: () => fetchDashboardChatbotLogs(filters),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
