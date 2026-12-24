import { useSearchParams } from "next/navigation";

/** Tab đang xem nằm trên đường dẫn (?tab=...), để liên kết từ Kun hay thông báo mở đúng phần và tải lại trang không mất chỗ. */
export function useTabParam<T extends string>(keys: readonly T[], fallback: T): [T, (next: T) => void] {
  const wanted = useSearchParams().get("tab");
  const setTab = (next: T) => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };
  return [keys.find((key) => key === wanted) ?? fallback, setTab];
}
