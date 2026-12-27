"use client";

import { RefObject, useEffect, useRef } from "react";
import { freezeBackground, lockPageScroll } from "@/lib/modal-freeze";

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), a[href], textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Hành vi chuẩn của hộp thoại khi đang mở: Esc để đóng, Tab quay vòng trong hộp, trả tiêu điểm về nơi mở, dừng hiệu ứng phía sau, và khóa cuộn trang nền
 * (mặc định chỉ trên điện thoại, nơi hộp phủ kín màn hình; `lockScroll: "always"` cho hộp thoại che cả trang).
 */
export function useDialogA11y(open: boolean, ref: RefObject<HTMLElement | null>, onClose: () => void, { lockScroll = "mobile" }: { lockScroll?: "mobile" | "always" } = {}) {
  // Giữ hàm đóng mới nhất để đổi hàm không làm chạy lại hiệu ứng (chạy lại sẽ giật tiêu điểm về nơi mở).
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Khóa cuộn phải đo trang, nên làm trước khi đổi kiểu dáng: đảo lại thì trình duyệt tính kiểu cả trang hai lần và khung mở bị khựng.
    const unlock = lockScroll === "always" || window.matchMedia("(max-width: 639px)").matches ? lockPageScroll() : null;
    const unfreeze = freezeBackground();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab" || !ref.current) return;
      const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      unfreeze();
      unlock?.();
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus({ preventScroll: true });
    };
  }, [lockScroll, open, ref]);
}
