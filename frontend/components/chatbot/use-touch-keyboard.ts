import { useEffect, type RefObject } from "react";

/** Màn cảm ứng: đưa con trỏ vào ô nhập là bàn phím bật lên, nên chỉ làm khi người dùng tự chạm. */
export const isTouchScreen = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * Bàn phím điện thoại phủ lên trang chứ không co trang lại: đo phần còn nhìn thấy để khung toàn màn hình vừa khít phía trên
 * bàn phím, ô nhập không bị che. `onResize` chạy sau mỗi lần đổi chiều cao để giữ tin mới nhất trong tầm nhìn.
 */
export function useVisibleHeight(active: boolean, ref: RefObject<HTMLElement | null>, onResize: () => void) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const update = () => {
      ref.current?.style.setProperty("--kun-height", `${viewport.height}px`);
      ref.current?.style.setProperty("--kun-top", `${viewport.offsetTop}px`);
      onResize();
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active, onResize, ref]);
}
