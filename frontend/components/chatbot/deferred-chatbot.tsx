"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { PUBLIC_CHATBOT_OPEN_EVENT } from "@/lib/public-ui-events";

const ChatbotWidget = dynamic(() => import("@/components/chatbot/chatbot-widget").then((module) => module.ChatbotWidget), { ssr: false });

// Khung chat Kun chỉ được tải khi trang đã rảnh (hoặc ngay khi có người bấm mở), để không tranh băng thông và bộ xử lý
// với nội dung chính lúc mới vào trang.
export function DeferredChatbot() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const start = () => setReady(true);
    const hasIdle = "requestIdleCallback" in window;
    const idle = hasIdle ? window.requestIdleCallback(start, { timeout: 3500 }) : window.setTimeout(start, 2500);
    window.addEventListener(PUBLIC_CHATBOT_OPEN_EVENT, start);
    return () => {
      if (hasIdle) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      window.removeEventListener(PUBLIC_CHATBOT_OPEN_EVENT, start);
    };
  }, []);

  return ready ? <ChatbotWidget /> : null;
}
