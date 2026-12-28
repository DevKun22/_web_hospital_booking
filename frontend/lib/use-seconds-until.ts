"use client";

import { useEffect, useState } from "react";

// Số giây còn lại tới mốc `until` (0 khi đã qua hoặc không đặt); chỉ chạy bộ đếm khi còn đang đếm.
export const useSecondsUntil = (until: number) => {
  const remaining = () => (until > 0 ? Math.max(Math.ceil((until - Date.now()) / 1000), 0) : 0);
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    if (until <= 0) return;
    // Cập nhật trong hàm gọi lại (không gọi setState trực tiếp trong effect): lần đầu ngay sau khi vẽ, sau đó mỗi giây.
    const tick = () => {
      const next = remaining();
      setSeconds(next);
      if (next === 0) window.clearInterval(timer);
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  return seconds;
};

export const formatCountdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
