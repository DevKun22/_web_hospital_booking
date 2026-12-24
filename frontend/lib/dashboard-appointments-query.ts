"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { liveQuery } from "@/lib/live-query";
import { queryKeys } from "@/lib/query-keys";
import type { Appointment, DoctorProfile, ListResult } from "@/lib/types";

export type DashboardAppointmentFilters = {
  status?: string;
  doctorId?: string;
  date?: string;
  phone?: string;
  bookingCode?: string;
  /** Tìm gần đúng theo mã lịch, SĐT hoặc tên người khám. */
  q?: string;
  billingState?: "PENDING_INVOICE" | "HAS_INVOICE";
  /** ACTIVE: chỉ lịch còn việc phải làm, máy chủ xếp theo mức ưu tiên. */
  view?: "ACTIVE";
  sort?: "created";
  page?: number;
  limit?: number;
};

export type DashboardAppointmentDoctorFilters = {
  page?: number;
  limit?: number;
};

export const fetchDashboardAppointments = (
  filters: DashboardAppointmentFilters,
) =>
  apiRequest<ListResult<Appointment>>("/dashboard/appointments", {
    query: filters,
  });

export const fetchDashboardAppointmentDoctors = (
  filters: DashboardAppointmentDoctorFilters,
) =>
  apiRequest<ListResult<DoctorProfile>>("/dashboard/doctors", {
    query: filters,
  });

export function useDashboardAppointments(filters: DashboardAppointmentFilters, enabled = true) {
  return useQuery({
    queryKey: queryKeys.dashboardAppointments(filters),
    queryFn: () => fetchDashboardAppointments(filters),
    enabled,
    placeholderData: keepPreviousData,
    ...liveQuery,
  });
}

/** Lịch đang mở: đọc theo mã, không lấy từ danh sách, vì lịch đổi trạng thái là rời bộ lọc đang xem. */
export function useDashboardAppointment(id?: string) {
  return useQuery({
    queryKey: queryKeys.dashboardAppointment(id),
    queryFn: () => apiRequest<Appointment>(`/dashboard/appointments/${id}`),
    enabled: Boolean(id),
    ...liveQuery,
  });
}

export function useDashboardPendingInvoiceAppointments(enabled: boolean) {
  const filters = {
    status: "COMPLETED",
    billingState: "PENDING_INVOICE" as const,
    page: 1,
    limit: 1,
  };

  return useQuery({
    queryKey: queryKeys.dashboardAppointments(filters),
    queryFn: () => fetchDashboardAppointments(filters),
    enabled,
    ...liveQuery,
  });
}

export function useDashboardAppointmentDoctors(
  filters: DashboardAppointmentDoctorFilters,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.dashboardDoctors(filters),
    queryFn: () => fetchDashboardAppointmentDoctors(filters),
    enabled,
    staleTime: 5 * 60_000,
  });
}
