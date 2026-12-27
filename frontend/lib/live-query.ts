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
  queryKeys.dashboardWorkCounts,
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

/**
 * Bắt đầu tải lại các dữ liệu này: màn đang mở tải ngay, màn chưa mở tải khi được mở. Cố ý không chờ tải xong: thao tác đã
 * lưu ở máy chủ nên nút phải nhả ra ngay.
 */
export const refreshQueries = async (client: QueryClient, keys: readonly (readonly unknown[])[]) => {
  keys.forEach((queryKey) => void client.invalidateQueries({ queryKey }));
};

export const refreshVisitData = (client: QueryClient) => refreshQueries(client, visitDataKeys);

/** Đưa bản máy chủ vừa trả vào các danh sách đang hiện, để dòng đổi trạng thái ngay mà không đợi tải lại. */
export const showUpdatedItem = <T extends { id: string }>(client: QueryClient, listKey: readonly unknown[], updated: T) => {
  client.setQueriesData<{ items?: T[] }>({ queryKey: listKey }, (data) =>
    Array.isArray(data?.items) && data.items.some((item) => item.id === updated.id)
      ? { ...data, items: data.items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)) }
      : data,
  );
};

/** Gọi sau mọi thao tác trên lịch hẹn, hồ sơ, đơn thuốc, hóa đơn hay cấp thuốc. */
export function useRefreshVisitData() {
  const client = useQueryClient();
  return useCallback(() => refreshVisitData(client), [client]);
}
