export function positivePage(value: string | null | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

// Điểm cuộn phụ thuộc chiều cao header và thanh kết quả, không dùng tọa độ cố định.
export function scrollToCatalogResults(results: HTMLElement | null) {
  if (!results) return;
  const bar = results.previousElementSibling;
  const offset = bar ? (parseFloat(getComputedStyle(bar).top) || 0) + bar.getBoundingClientRect().height + 12 : 12;
  window.scrollTo({ top: Math.max(0, window.scrollY + results.getBoundingClientRect().top - offset),
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}
