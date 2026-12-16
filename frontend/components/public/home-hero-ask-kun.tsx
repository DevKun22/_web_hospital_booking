"use client";

import { MessageCircleQuestion } from "lucide-react";
import { openPublicChatbot } from "@/lib/public-ui-events";

// Lối vào cho người chưa biết khám khoa nào: mở Kun để mô tả triệu chứng.
export function HomeHeroAskKun() {
  return (
    <button
      type="button"
      onClick={() => openPublicChatbot()}
      className="public-button-secondary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold"
    >
      <MessageCircleQuestion className="h-5 w-5" aria-hidden="true" />
      Hỏi Kun
    </button>
  );
}
