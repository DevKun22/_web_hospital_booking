import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

// Lịch hẹn, hồ sơ khám, đơn thuốc, hóa đơn và quầy thuốc đổi liên tục từ nhiều nơi (người khám trả tiền, bác sĩ khám, quầy thu).
// Danh sách và chi tiết dùng chung cấu hình này để cùng mới như nhau; danh mục ít đổi thì không cần.

export const LIVE_REFRESH_MS = 30_000;

/** Tải lại khi quay về tab, có mạng trở lại và mỗi 30 giây khi tab đang hiện (tab ẩn thì thư viện tự dừng). */
export const liveQuery = {
  staleTime: 10_000,
  refetchInterval: LIVE_REFRESH_MS,
  refetchOnReconnect: true,
  refetchOnWindowFocus: true,
} as const;

/** Mọi dữ liệu gắn với một lần khám: một thao tác ở màn này có thể đổi trạng thái ở các màn kia. */
export const visitDataKeys: readonly (readonly string[])[] = [
  queryKeys.dashboardOverview,
  queryKeys.dashboardInvoices,
  queryKeys.dashboardPrescriptions,
  ["dashboard", "appointments"],
  ["dashboard", "medical-records"],
  ["dashboard", "pharmacy"],
  ["dashboard", "doctor-overview"],
  ["dashboard", "doctor-time-slots"],
  ["dashboard", "statistics"],
  ["public", "available-slots"],
  ["public", "bootstrap"],
];

/** Màn đang mở tải lại ngay, màn chưa mở tải lại khi được mở. */
export const refreshVisitData = async (client: QueryClient) => {
  await Promise.all(visitDataKeys.map((queryKey) => client.invalidateQueries({ queryKey })));
};

/** Gọi sau mọi thao tác trên lịch hẹn, hồ sơ, đơn thuốc, hóa đơn hay cấp thuốc. */
export function useRefreshVisitData() {
  const client = useQueryClient();
  return useCallback(() => refreshVisitData(client), [client]);
}
