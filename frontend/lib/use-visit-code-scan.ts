import { useEffect, useRef } from "react";

/** Mã khám trong vé QR: mã lịch dạng BK... Tên và số điện thoại không khớp nên vẫn lọc như thường. */
export const visitCodeOf = (text: string) => {
  const code = text.trim().toUpperCase();
  return /^BK[A-Z0-9-]+$/.test(code) ? code : null;
};

/**
 * Quét mã khám ở quầy: máy quét gõ mã vào ô tìm rồi Enter, khớp đúng một lần khám thì mở luôn việc của quầy đó.
 * `find` trả null khi không có gì để mở; `missing` là lời báo cho trường hợp ấy.
 */
export function useVisitCodeScan<T>({ find, open, missing, clear, onError }: {
  find: (code: string) => Promise<T | null>;
  open: (item: T) => void;
  missing: string;
  /** Xóa ô tìm khi đã mở, để lần quét sau không nối vào mã cũ. */
  clear: () => void;
  onError: (message: string) => void;
}) {
  const running = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  // Máy quét gõ như bàn phím: đang không gõ ở ô nào và không mở hộp thoại thì chữ đầu tiên tự vào ô tìm, khỏi bấm chuột trước.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.altKey || event.metaKey) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && (active.isContentEditable || active.matches("input, textarea, select"))) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      input.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const submit = async (text: string) => {
    const code = visitCodeOf(text);
    if (!code || running.current) return;
    running.current = true;
    onError("");
    try {
      const item = await find(code);
      if (!item) return onError(missing);
      clear();
      open(item);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Không tìm được mã khám");
    } finally {
      running.current = false;
    }
  };
  return { input, submit };
}
