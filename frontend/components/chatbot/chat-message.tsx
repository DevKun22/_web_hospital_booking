import { AlertTriangle, BadgeCheck, Clock, FileText, Phone, RotateCcw, SearchX, ThumbsDown, ThumbsUp, WifiOff } from "lucide-react";
import Link from "next/link";
import { FollowUps } from "@/components/chatbot/follow-ups";
import { ListenButton } from "@/components/chatbot/listen-button";
import { ChatbotResultCards } from "@/components/chatbot/result-cards";
import { KunAvatar } from "@/components/chatbot/kun-avatar";
import { formatMessageTime, getNoInformationLinks, getQuickReplies, getSourceReviewLine, type ChatContact, type ChatWidgetMessage } from "@/lib/chatbot-ui";
import { FEEDBACK_REASONS, type FeedbackReason } from "@/lib/kun-review";
import type { ChatbotSuggestedAction } from "@/lib/types";

const NOTICE_KIND = {
  "no-info": { Icon: SearchX, title: "Kun chưa có thông tin này" },
  offline: { Icon: WifiOff, title: "Kun đang tạm nghỉ" },
  network: { Icon: WifiOff, title: "Kết nối gián đoạn" },
  "rate-limited": { Icon: Clock, title: "Nhắn hơi nhanh" },
  error: { Icon: AlertTriangle, title: "Chưa gửi được" },
} as const;

const RATINGS = [
  { value: "HELPFUL", label: "Câu trả lời hữu ích", Icon: ThumbsUp },
  { value: "NOT_HELPFUL", label: "Câu trả lời chưa đúng", Icon: ThumbsDown },
] as const;

/** Số cấp cứu y tế toàn quốc. */
const EMERGENCY_NUMBER = "115";

type Props = {
  message: ChatWidgetMessage;
  selectedSlotId?: string;
  disabled?: boolean;
  /** Tin mới nhất: chỉ tin này hiện gợi ý bước tiếp theo, tin cũ để lại như lịch sử. */
  isLatest?: boolean;
  onAction: (action: ChatbotSuggestedAction) => void;
  onRetry: () => void;
  onRate?: (messageId: string, value: "HELPFUL" | "NOT_HELPFUL" | null, reason?: FeedbackReason) => void;
  contact?: ChatContact;
};

const SentAt = ({ value }: { value?: string }) =>
  value ? <time dateTime={value} className="ml-auto px-1 text-[11px] text-[var(--public-muted)]">{formatMessageTime(value)}</time> : null;

// Một tin trong cuộc trò chuyện: người dùng (bên phải), Kun (bên trái, kèm nguồn và thẻ kết quả), thông báo hệ thống (viên thuốc),
// và cảnh báo cấp cứu (thẻ đỏ có nút gọi).
export function ChatMessage({ message, selectedSlotId, disabled, isLatest, onAction, onRetry, onRate, contact }: Props) {
  if (message.role === "system") {
    return (
      <div className="kun-enter flex justify-center">
        <span className="rounded-full border border-[var(--public-border)] bg-[var(--public-primary-soft)] px-3 py-1 text-xs font-medium text-[var(--public-primary-dark)]">{message.content}</span>
      </div>
    );
  }

  if (message.role === "user") {
    return (
      <div className="kun-enter flex flex-col items-end gap-0.5">
        <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--public-solid)] px-3 py-2 text-sm leading-6 text-white">{message.content}</p>
        <SentAt value={message.sentAt} />
      </div>
    );
  }

  if (message.role === "alert") {
    return (
      <div className="kun-enter flex items-end gap-2">
        <KunAvatar mood="alert" size={28} />
        <div className="max-w-[88%] rounded-xl rounded-bl-sm border border-[var(--public-danger)] bg-[var(--public-danger-soft)] p-3 text-sm leading-6 text-[var(--public-danger)]" role="alert">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Cần hỗ trợ khẩn cấp
          </p>
          <p className="mt-1">{message.content}</p>
          <div className="flex items-center">
            <ListenButton id={message.id} text={message.content} />
            <SentAt value={message.sentAt} />
          </div>
          <a
            href={`tel:${EMERGENCY_NUMBER}`}
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--public-danger)] px-3 text-sm font-semibold text-white"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            Gọi cấp cứu {EMERGENCY_NUMBER}
          </a>
        </div>
      </div>
    );
  }

  const notice = message.kind ? NOTICE_KIND[message.kind] : null;
  const canRate = Boolean(message.messageId && !message.kind && onRate);
  const askReason = canRate && message.feedback === "NOT_HELPFUL" && !message.feedbackReason;

  return (
    <div className="kun-enter flex items-end gap-2">
      <KunAvatar size={28} />
      <div
        className={`min-w-0 max-w-[88%] rounded-2xl rounded-bl-sm border px-3 py-2 text-sm leading-6 text-[var(--public-ink)] ${notice ? "border-dashed border-[var(--public-border)] bg-[var(--public-surface-muted)]" : "border-[var(--public-border)] bg-white"}`}
      >
        {notice ? (
          <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--public-muted)]">
            <notice.Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {notice.title}
          </p>
        ) : null}
        <p className="whitespace-pre-line">{message.content}</p>
        <ChatbotResultCards groups={message.results} actions={message.actions} selectedSlotId={selectedSlotId} disabled={disabled} onAction={onAction} />
        {message.sources?.length ? (
          <div className="mt-2 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface-muted)] px-2.5 py-2 text-[11px] text-[var(--public-muted)]">
            <p className="flex items-center gap-1.5">
              <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Nguồn</span>
            </p>
            <ul className="mt-1 space-y-1.5">
              {message.sources.slice(0, 3).map((source) => {
                const review = getSourceReviewLine(source);
                return (
                  <li key={source.id} className="flex flex-col items-start gap-0.5">
                    {source.url ? (
                      <Link
                        href={source.url}
                        className="rounded-full border border-[var(--public-border)] bg-[var(--public-surface-muted)] px-2 py-0.5 font-medium text-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]"
                      >
                        {source.title}
                      </Link>
                    ) : (
                      <span className="rounded-full border border-[var(--public-border)] px-2 py-0.5">{source.title}</span>
                    )}
                    {review ? (
                      <span className="flex items-center gap-1 pl-1">
                        <BadgeCheck className="h-3 w-3 shrink-0 text-[var(--public-success)]" aria-hidden="true" />
                        {review}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
        {message.kind === "no-info" ? (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Nơi có thể xem thêm">
            {getNoInformationLinks(contact).map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-10 items-center rounded-full border border-[var(--public-primary)] bg-[var(--public-primary-soft)] px-3 text-[13px] font-medium text-[var(--public-primary-dark)] hover:bg-white"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {message.retryable || message.id === "welcome" ? null : (
          <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-[var(--public-muted)]">
            <ListenButton id={message.id} text={message.content} />
            {/* Đã khen thì chỉ còn lời cảm ơn; đã chê thì còn đổi hoặc bỏ được. */}
            {canRate && message.feedback !== "HELPFUL"
              ? RATINGS.map(({ value, label, Icon }) => {
                  const chosen = message.feedback === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={disabled}
                      aria-pressed={chosen}
                      onClick={() => onRate?.(message.messageId as string, chosen ? null : value)}
                      aria-label={label}
                      title={chosen ? "Bấm lại để bỏ đánh giá" : label}
                      className={`flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--public-surface-muted)] hover:text-[var(--public-primary)] disabled:opacity-60 ${chosen ? "bg-[var(--public-primary-soft)] text-[var(--public-primary)]" : ""}`}
                    >
                      <Icon className="h-4 w-4" fill={chosen ? "currentColor" : "none"} aria-hidden="true" />
                    </button>
                  );
                })
              : null}
            {message.feedback && !askReason ? <p role="status" className="flex min-h-10 items-center">Cảm ơn Quý khách.</p> : null}
            <SentAt value={message.sentAt} />
          </div>
        )}
        {askReason ? (
          <div role="group" aria-label="Vì sao câu trả lời chưa đúng" className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--public-muted)]">
            <span role="status" className="w-full">Chưa đúng ở đâu ạ? Có thể bỏ qua.</span>
            {FEEDBACK_REASONS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                disabled={disabled}
                onClick={() => onRate?.(message.messageId as string, "NOT_HELPFUL", value)}
                className="min-h-9 rounded-full border border-[var(--public-border)] px-3 hover:border-[var(--public-primary)] hover:text-[var(--public-primary)] disabled:opacity-60"
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {isLatest && !message.retryable ? (
          <FollowUps
            actions={getQuickReplies(message.actions || [], message.results)}
            disabled={disabled}
            onPick={onAction}
          />
        ) : null}
        {message.retryable ? (
          <button type="button" onClick={onRetry} disabled={disabled} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--public-border)] px-3 text-xs font-medium text-[var(--public-primary)] hover:bg-[var(--public-primary-soft)] disabled:opacity-60">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Thử lại
          </button>
        ) : null}
      </div>
    </div>
  );
}
