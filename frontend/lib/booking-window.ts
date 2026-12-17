"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api";
import { usePublicPresentationPolicy } from "@/lib/public-presentation-policy-client";

// Khoảng đặt lịch trực tuyến do cơ sở khám cấu hình; web chỉ để hiển thị, máy chủ mới là nơi chặn.
export type BookingWindowInfo = { openDays: number; minLeadMinutes: number; lastDate: string };

export function useBookingWindow() {
  const policy = usePublicPresentationPolicy();
  return useQuery({
    queryKey: ["public", "booking-window"],
    queryFn: () => apiRequest<BookingWindowInfo>("/booking-window"),
    staleTime: policy.bookingWindowCacheSeconds * 1000,
    refetchOnWindowFocus: false,
  });
}
