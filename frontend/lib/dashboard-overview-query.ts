"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { liveQuery } from "@/lib/live-query";
import { queryKeys } from "@/lib/query-keys";
import type {
  Appointment,
  DashboardAppointmentStatistics,
  DashboardDepartmentStatistics,
  DashboardDoctorStatistics,
  DashboardRevenueStatistics,
  DashboardStatisticsOverview,
  MedicalRecord,
} from "@/lib/types";

export type DashboardStatisticsFilters = {
  from?: string;
  to?: string;
};

export type DashboardStatisticsData = {
  overview: DashboardStatisticsOverview;
  appointments: DashboardAppointmentStatistics;
  revenue: DashboardRevenueStatistics;
  doctors: DashboardDoctorStatistics;
  departments: DashboardDepartmentStatistics;
};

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

export const fetchDashboardStatistics = async (
  filters: DashboardStatisticsFilters,
): Promise<DashboardStatisticsData> =>
  apiRequest<DashboardStatisticsData>("/dashboard/statistics/workspace", {
    query: filters,
  });

export const fetchDoctorDashboardOverview = async (
  date: string,
): Promise<DoctorDashboardData> =>
  apiRequest<DoctorDashboardData>("/dashboard/statistics/doctor-workspace", {
    query: { date },
  });

export function useDashboardStatistics(
  filters: DashboardStatisticsFilters,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.dashboardStatistics(filters),
    queryFn: () => fetchDashboardStatistics(filters),
    enabled,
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
