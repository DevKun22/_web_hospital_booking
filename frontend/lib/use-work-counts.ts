"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { liveQuery } from "@/lib/live-query";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import type { DashboardUser } from "@/lib/types";

// Số việc đang chờ, dùng cho menu trái và các ô lọc: chỉ xin tổng số (limit 1) của từng hàng đợi.
// Khóa truy vấn nằm dưới khóa danh sách nên thao tác xong là số tự cập nhật.
type Counted = { pagination: { total: number } };

export function useWorkCounts(user: DashboardUser | null | undefined) {
  const seeAppointments = Boolean(user) && can(user, "appointment.view");
  const seeInvoices = Boolean(user) && can(user, "invoice.view");
  // Chờ xác nhận, chờ tiếp nhận là việc của quầy; bác sĩ đếm người đã đến.
  const frontDesk = seeAppointments && can(user, "appointment.front_desk");
  const options = liveQuery;
  const useAppointmentCount = (key: string, query: Record<string, string>, enabled: boolean) =>
    useQuery({
      queryKey: ["dashboard", "appointments", "count", key],
      queryFn: () => apiRequest<Counted>("/dashboard/appointments", { query: { ...query, page: 1, limit: 1 } }),
      enabled,
      ...options,
    }).data?.pagination.total;
  const useInvoiceCount = (status: string) =>
    useQuery({
      queryKey: [...queryKeys.dashboardInvoices, "count", status],
      queryFn: () => apiRequest<Counted>("/dashboard/invoices", { query: { status, page: 1, limit: 1 } }),
      enabled: seeInvoices,
      ...options,
    }).data?.pagination.total;

  const refundPending = useQuery({
    queryKey: [...queryKeys.dashboardInvoices, "count", "refund"],
    queryFn: () => apiRequest<Counted>("/dashboard/invoices", { query: { refundPending: true, page: 1, limit: 1 } }),
    enabled: seeInvoices,
    ...options,
  }).data?.pagination.total;

  return {
    refundPending,
    pendingConfirm: useAppointmentCount("pending", { status: "PENDING_CONFIRM" }, frontDesk),
    confirmed: useAppointmentCount("confirmed", { status: "CONFIRMED" }, frontDesk),
    checkedIn: useAppointmentCount("checked-in", { status: "CHECKED_IN" }, seeAppointments && !frontDesk),
    inProgress: useAppointmentCount("in-progress", { status: "IN_PROGRESS" }, seeAppointments),
    pendingInvoice: useAppointmentCount("pending-invoice", { status: "COMPLETED", billingState: "PENDING_INVOICE" }, seeAppointments && seeInvoices),
    unpaid: useInvoiceCount("UNPAID"),
    paid: useInvoiceCount("PAID"),
  };
}
