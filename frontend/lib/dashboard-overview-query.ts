"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { liveQuery } from "@/lib/live-query";
import { queryKeys } from "@/lib/query-keys";
import type { Appointment, MedicalRecord, OperationsOverviewData } from "@/lib/types";

export type UnfinishedRecord = Pick<MedicalRecord, "id" | "gaps"> & {
  appointment: Pick<MedicalRecord["appointment"], "bookingCode" | "appointmentDate" | "patientName">;
};

export type DoctorDashboardData = {
  todayAppointments: Appointment[];
  /** Vài ca đầu đã khám xong mà bác sĩ còn việc phải làm. */
  unfinishedRecords: UnfinishedRecord[];
  // Danh sách trên chỉ có vài mục đầu; số đếm đọc ở đây. `draftRecords` là mọi hồ sơ chưa công bố.
  counts: { overdue: number; draftRecords: number; unfinished: number; freeSlots: number };
};

export const fetchDoctorDashboardOverview = async (
  date: string,
): Promise<DoctorDashboardData> =>
  apiRequest<DoctorDashboardData>("/dashboard/statistics/doctor-workspace", {
    query: { date },
  });

export function useOperationsOverview(range: { from: string; to: string }) {
  return useQuery({
    queryKey: queryKeys.dashboardStatistics(range),
    queryFn: () => apiRequest<OperationsOverviewData>("/dashboard/statistics/overview", { query: range }),
    // Đổi khoảng ngày thì giữ số cũ tới khi có số mới, trang không nháy.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
  });
}

export function useDoctorDashboardOverview(date: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.dashboardDoctorOverview({ date }),
    queryFn: () => fetchDoctorDashboardOverview(date),
    enabled,
    ...liveQuery,
  });
}
