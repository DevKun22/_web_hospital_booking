import { useEffect, useRef } from "react";
import { apiRequest } from "@/lib/api";

/** Mở đúng mục khi đến trang từ thông báo (?open=MÃ): đọc mục đó từ `path/MÃ`, giao cho `open` rồi bỏ tham số khỏi địa chỉ. */
export function useOpenFromLink<T>(path: string, open: (item: T) => void, onError: (message: string) => void) {
  const handlers = useRef({ open, onError });
  useEffect(() => {
    handlers.current = { open, onError };
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const id = url.searchParams.get("open");
      if (!id) return;
      url.searchParams.delete("open");
      window.history.replaceState(window.history.state, "", url);
      apiRequest<T>(`${path}/${encodeURIComponent(id)}`)
        .then((item) => handlers.current.open(item))
        .catch((error: unknown) => handlers.current.onError(error instanceof Error ? error.message : "Không mở được mục của thông báo"));
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [path]);
}
