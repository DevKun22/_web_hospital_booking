import type { MouseEvent } from "react";

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function preferredScrollBehavior(behavior: ScrollBehavior = "smooth"): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : behavior;
}

// Cuộn mượt lên đầu trang (tức thì khi người dùng chọn giảm chuyển động) và bỏ phần neo (#mục) khỏi địa chỉ.
export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: preferredScrollBehavior() });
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

// Cuộn mượt tới một mục theo mã neo. Phần chừa chỗ cho đầu trang dính nằm ở `scroll-padding-top` của trang (trình duyệt tự tính),
// nên không cần đo, không hẹn giờ cuộn lại và không đổi địa chỉ trang: một lần cuộn, dừng đúng chỗ.
export function scrollToSection(id: string, behavior: ScrollBehavior = "smooth") {
  const target = document.getElementById(id);
  if (!target) return false;
  target.scrollIntoView({ behavior: preferredScrollBehavior(behavior), block: "start" });
  return true;
}
