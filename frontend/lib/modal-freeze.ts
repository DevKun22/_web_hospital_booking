// Khung phủ che trang (tìm kiếm, trò chuyện, đăng nhập, đặt lịch, menu...): hiệu ứng chạy ngầm phía sau (sóng, nền chìm, banner tự chuyển)
// vẫn tốn thời gian vẽ mỗi khung hình nên khung mở ra bị khựng và gõ phím bị trễ. Mọi khung phủ đi qua useDialogA11y nên dùng chung hai việc này.
export const MODAL_OPEN_CLASS = "public-modal-open";
let frozen = 0;
let locked = 0;

export const isModalOpen = () => typeof document !== "undefined" && document.documentElement.classList.contains(MODAL_OPEN_CLASS);

/** Đánh dấu trang để CSS dừng hiệu ứng nền và mã hẹn giờ biết mà đứng yên. Trả về hàm gỡ. */
export function freezeBackground() {
  frozen += 1;
  document.documentElement.classList.add(MODAL_OPEN_CLASS);
  return () => {
    frozen -= 1;
    if (frozen === 0) document.documentElement.classList.remove(MODAL_OPEN_CLASS);
  };
}

/** Khóa cuộn trang nền. Giữ nguyên chỗ của thanh cuộn để cả trang không xô ngang lúc mở và đóng. Trả về hàm gỡ. */
export function lockPageScroll() {
  const page = document.documentElement;
  locked += 1;
  if (locked === 1) {
    if (window.innerWidth > page.clientWidth) page.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";
  }
  return () => {
    locked -= 1;
    if (locked > 0) return;
    document.body.style.overflow = "";
    page.style.scrollbarGutter = "";
  };
}
