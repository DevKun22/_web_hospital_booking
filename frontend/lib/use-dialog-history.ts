"use client";

import { useEffect, useRef } from "react";

const KEY = "dialogOpen";

/**
 * Nút Back của trình duyệt đóng hộp thoại thay vì rời trang: mở hộp thoại thì thêm một mục lịch sử cùng địa chỉ.
 * `onBack` trả về true khi muốn giữ hộp thoại (đang cần hỏi lại), lúc đó mục lịch sử được thêm lại.
 */
export function useDialogHistory(open: boolean, onBack: () => boolean) {
  const back = useRef(onBack);
  useEffect(() => {
    back.current = onBack;
  }, [onBack]);
  const pendingPop = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const push = () => window.history.pushState({ ...window.history.state, [KEY]: true }, "");
    if (pendingPop.current !== null) {
      // Hiệu ứng chạy lại ngay (chế độ phát triển của React): giữ mục lịch sử đang có.
      window.clearTimeout(pendingPop.current);
      pendingPop.current = null;
    } else if (!window.history.state?.[KEY]) {
      // Không để trình duyệt tự kéo vị trí cuộn khi gỡ mục lịch sử: trang phía sau tự đưa người dùng tới lỗi hoặc bước cần sửa.
      window.history.scrollRestoration = "manual";
      push();
    }
    const onPop = () => {
      if (back.current()) push();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      pendingPop.current = window.setTimeout(() => {
        pendingPop.current = null;
        // Đã chuyển sang trang khác bằng liên kết trong hộp thoại thì mục lịch sử hiện tại không còn là của hộp thoại.
        if (!window.history.state?.[KEY]) return;
        window.addEventListener("popstate", () => { window.history.scrollRestoration = "auto"; }, { once: true });
        window.history.back();
      }, 0);
    };
  }, [open]);
}
