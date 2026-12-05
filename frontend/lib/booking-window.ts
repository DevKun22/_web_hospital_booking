"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";

// Khoảng đặt lịch trực tuyến do cơ sở khám cấu hình; web chỉ để hiển thị, máy chủ mới là nơi chặn.
export type BookingWindowInfo = { openDays: number; minLeadMinutes: number; lastDate: string };

export function useBookingWindow() {
  return useQuery({
    queryKey: ["public", "booking-window"],
    queryFn: () => apiRequest<BookingWindowInfo>("/booking-window"),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
