import { CalendarDays, ChevronRight, ClipboardList, FileHeart, Loader2, LogIn, Phone, Pill, ReceiptText, Stethoscope, UserRound } from "lucide-react";
import { ChatbotResultCards } from "@/components/chatbot/result-cards";
import { getHomeTitle, HOME_ACTIONS, type ChatWidgetMessage } from "@/lib/chatbot-ui";
import type { ChatbotSuggestedAction } from "@/lib/types";

const TILE_ICONS = { department: Stethoscope, doctor: UserRound, package: ClipboardList, slot: CalendarDays, invoice: ReceiptText, prescription: Pill, record: FileHeart };

type Props = {
  signedIn: boolean;
  /** Việc đang chờ của người đã đăng nhập; chưa có khi đang tải hoặc tải hỏng. */
  overview?: ChatWidgetMessage;
  loading: boolean;
  disabled?: boolean;
  onPick: (action: ChatbotSuggestedAction) => void;
};

// Màn mở của Kun khi chưa trò chuyện. Đã đăng nhập: việc đang chờ đứng đầu, rồi các mục cá nhân. Khách: bốn lối vào chính và lời mời đăng nhập.
export function ChatWelcome({ signedIn, overview, loading, disabled, onPick }: Props) {
  const { tiles, chips } = HOME_ACTIONS[signedIn ? "account" : "guest"];
  return (
    <div className="flex min-h-full flex-col">
      <h3 className="px-1 text-lg font-semibold leading-snug text-[var(--public-ink)]">{getHomeTitle(overview)}</h3>
      {loading ? (
        <p className="mt-2 flex items-center gap-2 px-1 text-sm text-[var(--public-muted)]" role="status">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Kun đang xem việc đang chờ…
        </p>
      ) : overview ? (
        <>
          <p className="mt-1 px-1 text-sm text-[var(--public-muted)]">{overview.content}</p>
          <ChatbotResultCards groups={overview.results} disabled={disabled} onAction={onPick} />
        </>
      ) : (
        <p className="mt-1 px-1 text-sm text-[var(--public-muted)]">Chọn một mục hoặc nhập câu hỏi ở ô bên dưới.</p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2" aria-label="Hỏi nhanh">
        {tiles.map(({ icon, ...action }) => {
          const Icon = TILE_ICONS[icon];
          return (
            <li key={action.label}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(action)}
                className="flex h-full min-h-14 w-full items-center gap-2.5 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] px-3 py-2 text-left text-sm font-medium leading-snug text-[var(--public-ink)] transition hover:border-[var(--public-primary)] hover:bg-[var(--public-primary-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] disabled:opacity-60"
              >
                <Icon className="h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
                {action.label}
              </button>
            </li>
          );
        })}
      </ul>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Gợi ý khác">
        {chips.map((action) => (
          <li key={action.label}>
            <button type="button" disabled={disabled} onClick={() => onPick(action)} className="min-h-10 rounded-full border border-[var(--public-primary)] px-3 text-[13px] font-medium text-[var(--public-primary-dark)] transition hover:bg-[var(--public-primary-soft)] disabled:opacity-60">
              {action.label}
            </button>
          </li>
        ))}
      </ul>
      {signedIn ? null : (
        <button
          type="button"
          onClick={() => onPick({ type: "LOGIN_REQUIRED", label: "Đăng nhập", payload: {} })}
          disabled={disabled}
          className="mt-3 flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] px-3 py-2 text-left text-sm text-[var(--public-text-soft)] transition hover:border-[var(--public-primary)] disabled:opacity-60"
        >
          <LogIn className="h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
          <span className="min-w-0 flex-1">Đăng nhập để xem lịch hẹn, hóa đơn của mình</span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
      <p className="mt-auto flex flex-wrap items-center gap-1.5 pt-4 text-sm text-[var(--public-text-soft)]">
        <Phone className="h-4 w-4 text-[var(--public-danger)]" aria-hidden="true" />
        Trường hợp cấp cứu, gọi <a href="tel:115" className="font-semibold text-[var(--public-danger)] underline underline-offset-4">115</a>
      </p>
    </div>
  );
}
