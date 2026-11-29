import type { MouseEvent } from "react";

// Cuộn mượt lên đầu trang (tức thì khi người dùng chọn giảm chuyển động) và bỏ phần neo (#mục) khỏi địa chỉ.
export function scrollToTop() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

// Bấm liên kết trỏ đúng trang đang xem (logo, Trang chủ, tab đang chọn ở thanh dưới): Next coi đó là điều hướng không đổi nên không cuộn gì cả.
// Chặn điều hướng và cuộn lên đầu; trả true khi đã xử lý. Bấm kèm phím Ctrl/Cmd/Shift hoặc chuột giữa vẫn để trình duyệt mở tab mới.
export function handleSamePageClick(event: MouseEvent, pathname: string, href: string) {
  if (pathname !== href || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  event.preventDefault();
  scrollToTop();
  return true;
}

// Cuộn tới một mục theo mã neo, trừ đúng chiều cao đầu trang đang dính (đo thật, không đoán), rồi cập nhật phần neo trên địa chỉ.
// Bố cục phía trên có thể còn đổi chiều cao khi ảnh và hiệu ứng vừa dựng xong nên sau khi cuộn mượt xong sẽ kiểm tra lại và chỉnh nếu lệch.
export function scrollToSection(id: string, behavior: ScrollBehavior = "smooth") {
  const target = document.getElementById(id);
  if (!target) return false;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const offset = () => (document.querySelector<HTMLElement>("header.sticky")?.getBoundingClientRect().height ?? 0) + 8;
  const top = () => Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset());
  window.scrollTo({ top: top(), behavior: reduce ? "auto" : behavior });
  window.history.replaceState(null, "", `#${id}`);
  // Chỉnh lại sau khi cuộn xong, tối đa hai lần; dừng nếu người dùng tự cuộn.
  let interrupted = false;
  const stop = () => { interrupted = true; };
  window.addEventListener("wheel", stop, { once: true, passive: true });
  window.addEventListener("touchstart", stop, { once: true, passive: true });
  for (const delay of [700, 1500]) {
    window.setTimeout(() => {
      if (interrupted) return;
      const drift = top() - window.scrollY;
      if (Math.abs(drift) > 6) window.scrollTo({ top: top(), behavior: "auto" });
    }, delay);
  }
  return true;
}
