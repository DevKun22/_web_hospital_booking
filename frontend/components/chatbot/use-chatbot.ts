"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { PatientApiError, patientApiRequest } from "@/lib/patient-portal-api";
import { loadOptionalPatientSession, PATIENT_SESSION_CHANGE_KEY, patientSessionQueryKey } from "@/lib/patient-session-client";
import {
  CHATBOT_STORAGE_KEY,
  describeChatError,
  getAskQuestion,
  getInputPlaceholder,
  getLoadingText,
  getNavigationTarget,
  isNoInformationReply,
  type ChatWidgetMessage,
  type ClearableField,
} from "@/lib/chatbot-ui";
import type { FeedbackReason } from "@/lib/kun-review";
import type {
  ChatBookingDraft,
  ChatbotDraftSummary,
  ChatbotMessageResponse,
  ChatbotSuggestedAction,
} from "@/lib/types";

// Toàn bộ trạng thái và thao tác của cuộc trò chuyện: giữ phiên, bản nháp đặt lịch, tin nhắn (lưu trong trình duyệt),
// gửi tin, thử lại khi lỗi, bỏ một lựa chọn. Giao diện chỉ việc hiển thị, không tự gọi máy chủ.

const STORAGE_KEY = CHATBOT_STORAGE_KEY;
/** Chỉ nhớ phần cuối của cuộc trò chuyện để bộ nhớ trình duyệt không phình ra. */
const MAX_STORED_MESSAGES = 40;
/** Quá hạn này thì bắt đầu cuộc trò chuyện mới: lịch trống và lựa chọn cũ đã lỗi thời. */
const STORED_TTL_MS = 24 * 60 * 60 * 1000;

/** Lối đi thay thế khi Kun không trả lời được: không phụ thuộc máy chủ chatbot (đều là nút chuyển trang hoặc gửi lại sau). */
const FALLBACK_ACTIONS: ChatbotSuggestedAction[] = [
  { type: "VIEW_DEPARTMENTS", label: "Xem chuyên khoa", payload: {} },
  { type: "VIEW_PACKAGES", label: "Xem gói khám", payload: {} },
  { type: "CONTACT_STAFF", label: "Hỏi nhân viên hỗ trợ", payload: {} },
];

const WELCOME: ChatWidgetMessage = {
  id: "welcome",
  role: "assistant",
  content: "Chào Quý khách, Kun là trợ lý ảo của DevKunCare, giúp tìm bác sĩ, gói khám, xem lịch trống và đặt lịch.",
};

type Stored = {
  version: 2;
  sessionId?: string;
  draft?: ChatBookingDraft;
  draftSummary?: ChatbotDraftSummary;
  messages?: ChatWidgetMessage[];
  savedAt?: number;
  /** Tài khoản sở hữu cuộc trò chuyện (đã đăng nhập khi trò chuyện); khác tài khoản hiện tại thì xóa, không để lộ lịch hẹn của người trước. */
  ownerId: string | null;
};

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const readStored = (): Stored | undefined => {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null") as Stored | null;
    return stored?.version === 2 && stored.savedAt && Date.now() - stored.savedAt < STORED_TTL_MS ? stored : undefined;
  } catch {
    return undefined;
  }
};

/** `echoText`: chữ hiện trong khung chat của người dùng khi khác với nội dung gửi đi (nút hỏi thêm: nhãn ngắn, gửi câu đầy đủ). */
type SendOptions = { action?: ChatbotSuggestedAction; echo?: boolean; echoText?: string };

export function useChatbot({ online }: { online: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Đã đăng nhập thì gửi qua máy chủ web (gắn phiên người khám) để Kun xem và hủy lịch của chính bạn; khách gọi thẳng API.
  const sessionQuery = useQuery({
    queryKey: patientSessionQueryKey,
    queryFn: loadOptionalPatientSession,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const currentUserId = sessionQuery.isSuccess && sessionQuery.isFetchedAfterMount && !sessionQuery.isFetching
    ? sessionQuery.data?.id ?? null
    : undefined;
  const [sessionId, setSessionId] = useState<string>();
  const [draft, setDraft] = useState<ChatBookingDraft>();
  const [draftSummary, setDraftSummary] = useState<ChatbotDraftSummary>();
  const [messages, setMessages] = useState<ChatWidgetMessage[]>([WELCOME]);
  const [sending, setSending] = useState(false);
  const [loadingText, setLoadingText] = useState(getLoadingText());
  const [placeholder, setPlaceholder] = useState(getInputPlaceholder());
  const [openingOverview, setOpeningOverview] = useState(false);
  const [notice, setNotice] = useState("");
  const [ownerId, setOwnerId] = useState<string | null>();
  const ready = currentUserId !== undefined && currentUserId === ownerId;
  const sendingRef = useRef(false);
  const ratingRef = useRef(new Set<string>());
  // Tăng mỗi khi bắt đầu lại: câu trả lời của cuộc trò chuyện cũ về muộn thì bỏ.
  const turnRef = useRef(0);
  const lastRequestRef = useRef<{ content: string; action?: ChatbotSuggestedAction } | undefined>(undefined);

  const invalidateTurn = useCallback(() => {
    turnRef.current += 1;
    sendingRef.current = false;
    setSending(false);
    lastRequestRef.current = undefined;
  }, []);

  const clearConversation = useCallback(() => {
    invalidateTurn();
    setSessionId(undefined);
    setDraft(undefined);
    setDraftSummary(undefined);
    setMessages([WELCOME]);
    setNotice("");
    setPlaceholder(getInputPlaceholder());
  }, [invalidateTurn]);

  useEffect(() => {
    if (currentUserId === undefined || currentUserId === ownerId) return;
    const timer = window.setTimeout(() => {
      if (ownerId === null) {
        // Khách vừa đăng nhập: giữ cuộc trò chuyện đang mở để backend chuyển bản nháp sang phiên mới.
        invalidateTurn();
      } else {
        clearConversation();
        const stored = ownerId === undefined ? readStored() : undefined;
        if (stored?.ownerId === currentUserId) {
          setSessionId(stored.sessionId);
          setDraft(stored.draft);
          setDraftSummary(stored.draftSummary);
          if (Array.isArray(stored.messages) && stored.messages.length) setMessages(stored.messages);
        }
      }
      setOwnerId(currentUserId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [clearConversation, currentUserId, invalidateTurn, ownerId]);

  useEffect(() => {
    if (!ready || ownerId === undefined) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: 2, sessionId, draft, draftSummary, messages: messages.slice(-MAX_STORED_MESSAGES), savedAt: Date.now(), ownerId } satisfies Stored),
      );
    } catch {
      // Trình duyệt chặn hoặc đầy bộ nhớ: cuộc trò chuyện vẫn chạy, chỉ không nhớ lại được.
    }
  }, [draft, draftSummary, messages, ownerId, ready, sessionId]);

  // Phiên đổi ở tab khác: ẩn dữ liệu đang mở và hỏi lại phiên theo cookie mới.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== PATIENT_SESSION_CHANGE_KEY) return;
      clearConversation();
      setOwnerId(undefined);
      void queryClient.cancelQueries({ queryKey: patientSessionQueryKey }).then(() =>
        queryClient.invalidateQueries({ queryKey: patientSessionQueryKey }));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [clearConversation, queryClient]);

  const isCurrentTurn = useCallback((turn: number) => {
    const session = queryClient.getQueryState<{ id: string } | null>(patientSessionQueryKey);
    return turn === turnRef.current && session?.status === "success" && (session.data?.id ?? null) === ownerId;
  }, [ownerId, queryClient]);

  const send = useCallback(
    async (content: string, { action, echo = !action, echoText }: SendOptions = {}) => {
      const text = content.trim();
      if (!text || !ready || sendingRef.current || !isCurrentTurn(turnRef.current)) return;

      // Nút chuyển trang (đặt lịch, tra cứu, liên hệ) đi thẳng tới trang đích, khỏi một vòng hỏi máy chủ.
      const target = action ? getNavigationTarget(action, draft, ownerId !== null) : null;
      if (target) {
        router.push(target);
        return;
      }
      if (!online) {
        setNotice("Chatbot đang tạm tắt. Quý khách gửi yêu cầu tư vấn để nhân viên hỗ trợ nhé.");
        return;
      }

      sendingRef.current = true;
      const turn = turnRef.current;
      const isOverview = action?.type === "ACCOUNT_OVERVIEW";
      setOpeningOverview(isOverview);
      lastRequestRef.current = { content: text, action };
      if (echo) setMessages((current) => [...current, { id: createId(), role: "user", content: echoText || text, sentAt: new Date().toISOString() }]);
      setNotice("");
      setPlaceholder(getInputPlaceholder(action));
      setLoadingText(getLoadingText(action));
      setSending(true);

      try {
        // Trạng thái hội thoại do máy chủ giữ: chỉ gửi mã phiên, tin nhắn và nút vừa bấm (không gửi bản nháp).
        const body = { sessionId, message: text, action: action && { type: action.type, label: action.label, payload: action.payload } };
        const askGuest = () => apiRequest<ChatbotMessageResponse>("/chatbot/message", { method: "POST", body });
        let result: ChatbotMessageResponse;
        if (ownerId !== null) {
          try {
            result = (await patientApiRequest<ChatbotMessageResponse>("/tro-ly", { method: "POST", body: JSON.stringify(body) })).data;
          } catch (error) {
            // Phiên vừa hết hạn: dừng lượt cũ, không gửi nội dung lịch hẹn qua đường khách.
            if (!(error instanceof PatientApiError) || error.status !== 401) throw error;
            if (isCurrentTurn(turn)) queryClient.setQueryData(patientSessionQueryKey, null);
            return;
          }
        } else {
          result = await askGuest();
        }
        if (!isCurrentTurn(turn)) return;
        setSessionId(result.sessionId);
        setDraft(result.draft);
        setDraftSummary(result.draftSummary);
        setMessages((current) => [
          ...current,
          {
            id: createId(),
            role: result.state === "EMERGENCY_CARE" ? "alert" : "assistant",
            content: result.reply,
            sentAt: new Date().toISOString(),
            kind: isNoInformationReply(result) ? "no-info" : undefined,
            isOverview,
            messageId: result.messageId,
            results: result.results,
            sources: result.sources,
            actions: result.suggestedActions,
          },
        ]);
      } catch (error) {
        // Lời nhắc việc lúc mở khung là phần thêm: tải hỏng thì màn mở vẫn dùng được, không báo lỗi.
        if (!isCurrentTurn(turn) || isOverview) return;
        const failure = describeChatError(error, typeof navigator === "undefined" ? true : navigator.onLine);
        setMessages((current) => [
          ...current,
          {
            id: createId(),
            role: "assistant",
            content: failure.content,
            kind: failure.kind,
            retryable: failure.retryable,
            // Kun tạm nghỉ hoặc đang nghỉ giữa chừng: vẫn cho lối đi khác thay vì dừng ở lời xin lỗi.
            actions: failure.kind === "offline" || failure.kind === "rate-limited" ? FALLBACK_ACTIONS : undefined,
          },
        ]);
      } finally {
        if (turn === turnRef.current) {
          sendingRef.current = false;
          setSending(false);
        }
      }
    },
    [draft, isCurrentTurn, online, ownerId, queryClient, ready, router, sessionId],
  );

  /** Bấm một gợi ý: nút hỏi thêm gửi câu hỏi đầy đủ như người dùng gõ; các nút còn lại gửi kèm thao tác để máy chủ dựng bước kế tiếp. */
  const pick = useCallback(
    (action: ChatbotSuggestedAction) => {
      if (!online || !ready || sendingRef.current || !isCurrentTurn(turnRef.current)) return false;
      const question = getAskQuestion(action);
      if (question) void send(question, { echoText: action.label });
      // Tóm tắt bài viết bắt đầu từ trang bài viết: hiện yêu cầu của người dùng trong khung chat để cuộc trò chuyện đọc liền mạch.
      else if (action.type === "SUMMARIZE_ARTICLE") void send(action.label, { action, echo: true });
      else void send(action.label, { action });
      return true;
    },
    [isCurrentTurn, online, ready, send],
  );

  /** Gửi, đổi hoặc bỏ (null) đánh giá một câu trả lời, kèm lý do chê nếu có; hiện ngay, lỗi mạng thì hoàn lại và nhắc thử lại. */
  const rate = useCallback(
    async (messageId: string, value: "HELPFUL" | "NOT_HELPFUL" | null, reason?: FeedbackReason) => {
      // Mỗi câu gửi xong lần này mới nhận lần bấm tiếp, để máy chủ giữ đúng lựa chọn cuối.
      if (!ready || !sessionId || ratingRef.current.has(messageId)) return;
      const previous = messages.find((item) => item.messageId === messageId);
      ratingRef.current.add(messageId);
      const turn = turnRef.current;
      const set = (changes: Pick<ChatWidgetMessage, "feedback" | "feedbackReason">) =>
        setMessages((current) => current.map((item) => (item.messageId === messageId ? { ...item, ...changes } : item)));
      set({ feedback: value ?? undefined, feedbackReason: reason });
      try {
        await apiRequest("/chatbot/feedback", { method: "POST", body: { sessionId, messageId, value, reason } });
      } catch {
        if (!isCurrentTurn(turn)) return;
        set({ feedback: previous?.feedback, feedbackReason: previous?.feedbackReason });
        setNotice("Chưa gửi được phản hồi, Quý khách thử lại sau nhé.");
      } finally {
        ratingRef.current.delete(messageId);
      }
    },
    [isCurrentTurn, messages, ready, sessionId],
  );

  /** Gửi lại yêu cầu vừa lỗi (không lặp tin của người dùng). */
  const retry = useCallback(() => {
    const last = lastRequestRef.current;
    if (!last) return;
    setMessages((current) => current.filter((item) => !item.retryable));
    void send(last.content, { action: last.action, echo: false });
  }, [send]);

  /** Bỏ một lựa chọn đã chọn (khoa, gói, bác sĩ, giờ); máy chủ trả về bước phù hợp kế tiếp. */
  const clearSelection = useCallback(
    (field: ClearableField, label: string) => {
      setMessages((current) => [...current, { id: createId(), role: "system", content: `Đã bỏ: ${label}` }]);
      void send(`Bỏ ${label}`, { action: { type: "CLEAR_SELECTION", label: `Bỏ ${label}`, payload: { field } } });
    },
    [send],
  );

  const reset = useCallback(() => {
    clearConversation();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Không xóa được bộ nhớ trình duyệt thì bỏ qua.
    }
  }, [clearConversation]);

  return {
    ready, sessionError: sessionQuery.isError, recheckSession: sessionQuery.refetch,
    signedIn: ready && ownerId !== null,
    messages: ready ? messages : [WELCOME],
    draft: ready ? draft : undefined,
    draftSummary: ready ? draftSummary : undefined,
    sending: ready && sending,
    openingOverview: ready && sending && openingOverview,
    loadingText, placeholder, notice: ready ? notice : "",
    send, pick, rate, retry, clearSelection, reset,
  };
}
