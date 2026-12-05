"use client";

import { MessageCircleQuestion } from "lucide-react";
import { openPublicChatbot } from "@/lib/public-ui-events";

// Ô cuối trong lưới chuyên khoa: lối vào cho người chưa biết nên khám khoa nào.
export function AskKunTile() {
  return (
    <button
      type="button"
      onClick={() => openPublicChatbot()}
      className="flex h-full min-h-24 w-full flex-col items-start justify-center gap-1 rounded-xl border border-[var(--public-primary)] bg-[var(--public-primary-soft)] p-3 text-left transition hover:-translate-y-0.5 motion-reduce:transform-none sm:p-4"
    >
      <span className="text-base font-semibold text-[var(--public-primary-dark)]">Chưa rõ nên khám khoa nào?</span>
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--public-primary)]">
        <MessageCircleQuestion className="h-4 w-4" aria-hidden="true" />
        Hỏi Kun để được gợi ý
      </span>
    </button>
  );
}
