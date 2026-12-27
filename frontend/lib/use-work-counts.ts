"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { liveQuery } from "@/lib/live-query";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import type { DashboardUser } from "@/lib/types";

type WorkCounts = Partial<
  Record<"pendingConfirm" | "confirmed" | "checkedIn" | "inProgress" | "pendingInvoice" | "unpaid" | "paid" | "refundPending", number>
>;

const NO_COUNTS: WorkCounts = {};

// Số việc đang chờ, dùng cho menu trái và các ô lọc. Máy chủ đếm hết trong một yêu cầu và chỉ trả số mà vai trò được xem.
export function useWorkCounts(user: DashboardUser | null | undefined): WorkCounts {
  return (
    useQuery({
      queryKey: queryKeys.dashboardWorkCounts,
      queryFn: () => apiRequest<WorkCounts>("/dashboard/statistics/work-counts"),
      enabled: Boolean(user) && (can(user, "appointment.view") || can(user, "invoice.view")),
      ...liveQuery,
    }).data ?? NO_COUNTS
  );
}
