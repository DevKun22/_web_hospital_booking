"use client";

import { Square, Volume2 } from "lucide-react";
import { useReadAloud } from "@/components/chatbot/kun-voice";

const LOOKS = {
  answer: {
    className: "inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]",
    icon: "h-3.5 w-3.5",
    start: { text: "Nghe", label: "Nghe câu trả lời" },
    stop: { text: "Dừng", label: "Dừng đọc câu trả lời" },
  },
  article: {
    className: "inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--public-primary)] bg-[var(--public-surface)] px-4 text-sm font-semibold text-[var(--public-primary)] transition hover:bg-[var(--public-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)]",
    icon: "h-4 w-4",
    start: { text: "Nghe bài này", label: undefined },
    stop: { text: "Dừng đọc", label: undefined },
  },
};

/** Nút "Nghe" cho câu trả lời của Kun và bài viết. Nút luôn hiện; trình duyệt thiếu giọng tiếng Việt thì bấm vào mới báo cách khắc phục. */
export function ListenButton({ id, text, look = "answer" }: { id: string; text: string; look?: keyof typeof LOOKS }) {
  const { missingVoice, active, toggle } = useReadAloud(id, text);
  const { className, icon, start, stop } = LOOKS[look];
  const Icon = active ? Square : Volume2;
  const words = active ? stop : start;
  return (
    <>
      <button type="button" onClick={toggle} aria-label={words.label} className={className}>
        <Icon className={icon} aria-hidden="true" />
        {words.text}
      </button>
      {missingVoice ? (
        <p role="status" className="order-last basis-full rounded-lg bg-[var(--public-warning-soft)] px-3 py-2 text-sm text-[var(--public-warning)]">
          Trình duyệt này chưa có giọng đọc tiếng Việt. Quý khách thử mở trang bằng Microsoft Edge để nghe nhé.
        </p>
      ) : null}
    </>
  );
}
