"use client";

import { useEffect } from "react";

// Khung phủ che trang (tìm kiếm, trò chuyện): mọi hiệu ứng chạy ngầm phía sau (sóng, nền chìm, banner tự chuyển, hàng thẻ tự trượt)
// vẫn tốn thời gian vẽ mỗi khung hình nên gõ phím bị trễ gấp nhiều lần. Đánh dấu trang để CSS dừng hiệu ứng và mã hẹn giờ biết mà đứng yên.
export const MODAL_OPEN_CLASS = "public-modal-open";
let open = 0;

export const isModalOpen = () => typeof document !== "undefined" && document.documentElement.classList.contains(MODAL_OPEN_CLASS);

export function useModalFreeze(active: boolean) {
  useEffect(() => {
    if (!active) return;
    open += 1;
    document.documentElement.classList.add(MODAL_OPEN_CLASS);
    return () => {
      open -= 1;
      if (open <= 0) document.documentElement.classList.remove(MODAL_OPEN_CLASS);
    };
  }, [active]);
}
