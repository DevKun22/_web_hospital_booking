import type { KeyboardEvent } from "react";

// Phím mũi tên đi qua các dòng chọn được (đánh dấu data-search-option) trong khung tìm kiếm; Enter trên dòng đang chọn mở như bấm chuột.
export function moveSearchFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const root = event.currentTarget;
  const input = root.querySelector<HTMLInputElement>("input");
  const options = Array.from(root.querySelectorAll<HTMLElement>("[data-search-option]"));
  if (!options.length) return;
  event.preventDefault();
  const index = options.indexOf(document.activeElement as HTMLElement);
  const next = event.key === "ArrowDown" ? index + 1 : index - 1;
  if (next < 0) {
    (index === 0 ? input : options[options.length - 1])?.focus();
    return;
  }
  options[Math.min(next, options.length - 1)].focus();
}
