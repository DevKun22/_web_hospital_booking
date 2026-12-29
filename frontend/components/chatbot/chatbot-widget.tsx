"use client";

import { ArrowDown, Maximize2, Minimize2, RotateCcw, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatbotSuggestedAction } from "@/lib/types";
import { BookingCard } from "@/components/chatbot/booking-card";
import { ChatComposer } from "@/components/chatbot/chat-composer";
import { ChatMessage } from "@/components/chatbot/chat-message";
import { ChatProgress } from "@/components/chatbot/chat-progress";
import { ChatTyping } from "@/components/chatbot/chat-typing";
import { ChatWelcome } from "@/components/chatbot/chat-welcome";
import { ChatbotLauncher } from "@/components/chatbot/chatbot-launcher";
import { KunAvatar } from "@/components/chatbot/kun-avatar";
import { useChatbot } from "@/components/chatbot/use-chatbot";
import { isTouchScreen, useVisibleHeight } from "@/components/chatbot/use-touch-keyboard";
import { WaveEdge } from "@/components/public/wave-edge";
import { buildKunBookingHref, isChatHome } from "@/lib/chatbot-ui";
import { preferredScrollBehavior } from "@/lib/scroll-top";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { usePublicChatbotSettings } from "@/lib/public-chatbot-query";
import { usePublicSiteSettings } from "@/lib/public-bootstrap-client";
import { PUBLIC_CHATBOT_OPEN_EVENT, setPublicFloatingPanelVisibility, takePendingChatbotOpen } from "@/lib/public-ui-events";

// Trợ lý ảo Kun trên website công khai: nút nổi và khung trò chuyện. Logic ở use-chatbot, từng phần giao diện ở các tệp cùng thư mục.
export function ChatbotWidget() {
  const router = useRouter();
  const pathname = usePathname();
  const settingsQuery = usePublicChatbotSettings();
  const runtime = settingsQuery.data?.value;
  const online = !settingsQuery.isError && Boolean(settingsQuery.data?.isActive && (runtime?.aiEnabled || runtime?.faqEnabled || runtime?.fallbackEnabled));
  const statusText = settingsQuery.isError ? "Chưa kiểm tra được trạng thái" : settingsQuery.isPending ? "Đang kiểm tra trạng thái" : online ? "Đang sẵn sàng hỗ trợ" : "Đang tạm nghỉ";

  const siteSettings = usePublicSiteSettings();
  const contact = { hotline: siteSettings.data?.hotline, email: siteSettings.data?.email };
  const chat = useChatbot({ online });
  const { ready, sending, pick } = chat;
  const [open, setOpen] = useState(false);
  const [pendingStart, setPendingStart] = useState<ChatbotSuggestedAction>();
  // Máy tính: phóng to khung khi cần đọc nhiều; điện thoại vốn đã toàn màn hình.
  const [expanded, setExpanded] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const dialogRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  // Đang theo tin mới nhất; chỉ thôi khi người dùng tự cuộn lên đọc tin cũ.
  const followRef = useRef(true);
  const lastTopRef = useRef(0);
  const nearBottomRef = useRef(false);
  /** Đang tự cuộn xuống cuối: chưa tới nơi thì cũng không chớp nút về tin mới nhất. */
  const headingDownRef = useRef(false);
  const seenIdRef = useRef<string | undefined>(undefined);
  const prevPathRef = useRef(pathname);
  const close = useCallback(() => {
    setConfirmReset(false);
    setOpen(false);
    setPendingStart(undefined);
  }, []);

  useDialogA11y(open, dialogRef, close);

  const openChat = useCallback((start?: ChatbotSuggestedAction) => {
    setOpen(true);
    if (start) setPendingStart(start);
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      takePendingChatbotOpen();
      openChat((event as CustomEvent<ChatbotSuggestedAction | undefined>).detail);
    };
    // Chỉ lấy yêu cầu trong callback còn hiệu lực để lần dựng lại hiệu ứng không làm mất nó.
    const replay = window.setTimeout(() => {
      const pending = takePendingChatbotOpen();
      if (pending) openChat(pending.start);
    }, 0);
    window.addEventListener(PUBLIC_CHATBOT_OPEN_EVENT, onOpen);
    return () => {
      window.clearTimeout(replay);
      window.removeEventListener(PUBLIC_CHATBOT_OPEN_EVENT, onOpen);
    };
  }, [openChat]);

  useEffect(() => {
    if (!open || !pendingStart || !online || !ready || sending) return;
    const timer = window.setTimeout(() => {
      if (pick(pendingStart)) setPendingStart(undefined);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, online, ready, sending, pendingStart, pick]);

  // Vừa mở khung chat khi đã đăng nhập: nhắc việc đang chờ, mỗi cuộc trò chuyện một lần.
  const overviewAskedRef = useRef(false);
  const untouched = chat.messages.length === 1 && chat.messages[0].id === "welcome";
  useEffect(() => {
    if (!open || !chat.signedIn) overviewAskedRef.current = false;
    if (!open || !chat.signedIn || !untouched || pendingStart || !online || !ready || sending || overviewAskedRef.current) return;
    const timer = window.setTimeout(() => {
      overviewAskedRef.current = pick({ type: "ACCOUNT_OVERVIEW", label: "Việc cần làm", payload: {} });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, chat.signedIn, untouched, pendingStart, online, ready, sending, pick]);

  useEffect(() => {
    setPublicFloatingPanelVisibility(open);
    return () => setPublicFloatingPanelVisibility(false);
  }, [open]);

  // Chuyển sang trang khác (bấm link nguồn, nút tiếp tục đặt lịch...) thì tự đóng khung chat để không che trang mới trên điện thoại.
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      close();
    }
  }, [close, pathname]);

  useEffect(() => {
    if (!open) return;
    // Điện thoại: không tự đưa con trỏ vào ô nhập, kẻo bàn phím bật lên che nửa màn mở.
    const timer = window.setTimeout(() => (isTouchScreen() ? dialogRef : inputRef).current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  const scrollToBottom = useCallback(() => {
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: preferredScrollBehavior() });
    followRef.current = true;
    headingDownRef.current = true;
    setShowScrollDown(false);
    setHasUnread(false);
  }, []);

  // Có tin mới thì cuộn theo, trừ khi người dùng đang đọc tin cũ. Câu trả lời có thẻ thì đưa phần đầu lên để đọc từ đầu, giống app.
  const last = chat.messages[chat.messages.length - 1];
  const lastId = last?.id;
  const fromUser = last?.role === "user";
  const hasCards = !fromUser && Boolean(last?.results?.length);
  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const unseen = !fromUser && !sending && lastId !== seenIdRef.current;
    if (!sending) seenIdRef.current = lastId;
    if (!followRef.current && !fromUser) {
      if (unseen) setHasUnread(true);
      return;
    }
    const latestMessage = endRef.current?.previousElementSibling;
    if (!hasCards || sending || !list || !latestMessage) return scrollToBottom();
    headingDownRef.current = false;
    list.scrollTo({ top: list.scrollTop + latestMessage.getBoundingClientRect().top - list.getBoundingClientRect().top - 12, behavior: preferredScrollBehavior() });
  }, [lastId, fromUser, hasCards, sending, open, scrollToBottom]);

  // Bàn phím mở hoặc đóng làm khung đổi chiều cao: đang ở cuối thì giữ nguyên ở cuối.
  const keepAtBottom = useCallback(() => {
    const list = listRef.current;
    if (list && nearBottomRef.current) list.scrollTop = list.scrollHeight;
  }, []);
  useVisibleHeight(open, dialogRef, keepAtBottom);

  const handleListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    // Cuộn mượt xuống đáy cũng phát sự kiện này; chỉ cuộn ngược lên mới là người dùng muốn đọc tin cũ.
    if (nearBottom) followRef.current = true;
    else if (el.scrollTop < lastTopRef.current - 4) followRef.current = headingDownRef.current = false;
    lastTopRef.current = el.scrollTop;
    nearBottomRef.current = nearBottom;
    if (nearBottom) {
      headingDownRef.current = false;
      setHasUnread(false);
    }
    setShowScrollDown(!nearBottom && !headingDownRef.current);
  };

  const latest = [...chat.messages].reverse().find((item) => item.role === "assistant" || item.role === "alert");
  const fresh = isChatHome(chat.messages) && (!chat.sending || chat.openingOverview);
  const mood = chat.sending ? "thinking" : latest?.role === "alert" ? "alert" : "idle";
  const blocked = !online || !ready || Boolean(pendingStart);
  const startupError = settingsQuery.isError || chat.sessionError;

  return (
    <div className="public-floating-utility fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-[var(--z-float)] sm:bottom-6 sm:right-6">
      {open ? (
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="kun-title"
          tabIndex={-1}
          onClick={(event) => {
            // Thẻ dẫn tới đúng trang đang mở thì đường dẫn không đổi, nên phải tự đóng khung chat để thấy trang.
            const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
            if (link && !link.target && link.origin === window.location.origin && link.pathname === pathname) close();
          }}
          className={`kun-panel transition-[width,height] duration-200 motion-reduce:transition-none ${expanded ? "h-[calc(100dvh-3rem)] w-[min(720px,calc(100vw-3rem))]" : "h-[min(640px,calc(100dvh-2rem-env(safe-area-inset-bottom)))] w-[min(400px,calc(100vw-1.5rem))]"} flex flex-col overflow-hidden rounded-2xl border border-[var(--public-border)] bg-white shadow-2xl ring-1 ring-[var(--public-primary-soft)] outline-none max-sm:fixed max-sm:inset-x-0 max-sm:bottom-auto max-sm:top-[var(--kun-top,0px)] max-sm:h-[var(--kun-height,100dvh)] max-sm:w-screen max-sm:transition-none max-sm:rounded-none`}
        >
          <header className="relative flex items-center justify-between gap-2 overflow-hidden bg-[var(--public-solid)] px-4 pb-5 pt-2.5 text-white">
            <div className="relative z-10 flex min-w-0 items-center gap-2.5">
              <span className="rounded-full bg-white p-0.5"><KunAvatar mood={mood} size={36} /></span>
              <div className="min-w-0">
                <h2 id="kun-title" className="truncate text-sm font-semibold text-white">
                  Kun
                </h2>
                <p className="flex items-center gap-1.5 truncate text-xs text-white/85">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${online ? "bg-[var(--footer-accent)]" : "bg-white/50"}`} aria-hidden="true" />
                  {online ? "Trợ lý ảo, không thay bác sĩ" : statusText}
                </p>
              </div>
            </div>
            <div className="relative z-10 flex items-center">
              {fresh ? null : (
              <button
                type="button"
                onClick={() => {
                  if (chat.draftSummary || chat.messages.length > 2) setConfirmReset((current) => !current);
                  else chat.reset();
                }}
                aria-expanded={confirmReset}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                aria-label="Bắt đầu cuộc trò chuyện mới"
                title="Bắt đầu lại"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded((current) => !current)}
                aria-pressed={expanded}
                aria-label={expanded ? "Thu nhỏ khung trò chuyện" : "Phóng to khung trò chuyện"}
                title={expanded ? "Thu nhỏ" : "Phóng to"}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white max-sm:hidden"
              >
                {expanded ? <Minimize2 className="h-4 w-4" aria-hidden="true" /> : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={close}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <WaveEdge fill="var(--public-canvas)" />
          </header>

          <ChatProgress summary={chat.draftSummary} disabled={blocked || sending} onClear={chat.clearSelection} />

          {confirmReset ? (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--public-border)] bg-[var(--public-primary-soft)] px-3 py-2 text-xs text-[var(--public-ink)]" role="status">
              <span className="font-medium">Xóa cuộc trò chuyện và bản nháp hiện tại?</span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-8 rounded-lg border border-[var(--public-border)] bg-white px-2.5 font-medium text-[var(--public-text-soft)] hover:bg-[var(--public-surface-muted)]"
                >
                  Giữ lại
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    setPendingStart(undefined);
                    chat.reset();
                  }}
                  className="min-h-8 rounded-lg bg-[var(--public-solid)] px-2.5 font-semibold text-white hover:opacity-95"
                >
                  Bắt đầu lại
                </button>
              </div>
            </div>
          ) : null}

          <div className="relative flex min-h-0 flex-1 flex-col">
            <div ref={listRef} onScroll={handleListScroll} className="flex-1 space-y-3 overflow-x-hidden overflow-y-auto bg-[var(--public-canvas)] px-3 py-4" aria-live="polite">
              {fresh ? (
                <ChatWelcome signedIn={chat.signedIn} overview={chat.messages[1]} loading={chat.openingOverview} disabled={blocked || sending} onPick={chat.pick} />
              ) : chat.messages.map((item) => (
                <ChatMessage
                  key={item.id}
                  message={item}
                  selectedSlotId={chat.draftSummary?.slot?.id}
                  disabled={sending || blocked}
                  isLatest={item.id === chat.messages[chat.messages.length - 1]?.id && !chat.sending}
                  onAction={chat.pick}
                  onRetry={chat.retry}
                  onRate={chat.rate}
                  contact={contact}
                />
              ))}
              {chat.sending ? <ChatTyping text={chat.loadingText} /> : null}
              <div ref={endRef} />
            </div>
            {(showScrollDown || hasUnread) && !fresh ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <button
                  key={hasUnread ? "tin-moi" : "mui-ten"}
                  type="button"
                  onClick={scrollToBottom}
                  className={`kun-enter pointer-events-auto flex h-11 items-center justify-center gap-2 rounded-full border border-[var(--public-primary)] text-sm font-semibold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] ${
                    hasUnread
                      ? "bg-[var(--public-primary)] px-4 text-white hover:bg-[var(--public-primary-hover)]"
                      : "w-11 bg-white text-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]"
                  }`}
                  aria-label={hasUnread ? "Tin mới, cuộn xuống tin mới nhất" : "Cuộn xuống tin mới nhất"}
                >
                  <ArrowDown className="h-5 w-5" aria-hidden="true" />
                  {hasUnread ? "Tin mới" : null}
                </button>
              </div>
            ) : null}
          </div>

          <div className="border-t border-[var(--public-divider)] bg-white pt-2">
            <BookingCard summary={chat.draftSummary} onContinue={() => {
              const slot = chat.draftSummary?.slot;
              if (slot) router.push(buildKunBookingHref(chat.draft, { date: slot.date, timeSlotId: slot.id }));
            }} />
            {startupError ? (
              <div className="px-3 pb-2 text-xs text-[var(--public-danger)]" role="status">
                Chưa kết nối được với Kun.{pendingStart ? " Câu hỏi đang chờ gửi." : ""}{" "}
                <button type="button" className="font-semibold underline" onClick={() => {
                  if (settingsQuery.isError) void settingsQuery.refetch();
                  if (chat.sessionError) void chat.recheckSession();
                }}>Thử lại kết nối</button>
              </div>
            ) : pendingStart ? (
              <p className="px-3 pb-2 text-xs text-[var(--public-muted)]" role="status">
                {settingsQuery.isSuccess && !online ? "Kun đang tạm nghỉ. Câu hỏi đang chờ gửi." : "Kun sẽ gửi câu hỏi khi sẵn sàng."}
              </p>
            ) : chat.notice ? (
              <p className="px-3 pb-2 text-xs text-[var(--public-danger)]" role="alert">
                {chat.notice}
              </p>
            ) : null}
            <ChatComposer ref={inputRef} placeholder={chat.placeholder} disabled={blocked} sending={sending} onSend={(text) => void chat.send(text)} />
          </div>
        </section>
      ) : (
        <ChatbotLauncher online={online} statusText={statusText} onOpen={openChat} />
      )}
    </div>
  );
}
