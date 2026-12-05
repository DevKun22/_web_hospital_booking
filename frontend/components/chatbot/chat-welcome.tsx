import { Phone } from "lucide-react";
import { actionIcon } from "@/components/chatbot/follow-ups";
import type { ChatbotSuggestedAction } from "@/lib/types";

// Màn chào khi chưa trò chuyện: bốn lối vào lớn và lời nhắc cấp cứu. Gửi tin đầu tiên thì chuyển sang dòng trò chuyện.
export function ChatWelcome({ actions, disabled, onPick }: { actions: ChatbotSuggestedAction[]; disabled?: boolean; onPick: (action: ChatbotSuggestedAction) => void }) {
  return (
    <div className="flex min-h-full flex-col">
      <h3 className="px-1 text-lg font-semibold leading-snug text-[var(--public-ink)]">Kun có thể giúp gì cho Quý khách?</h3>
      <p className="mt-1 px-1 text-sm text-[var(--public-muted)]">Chọn một mục hoặc nhập câu hỏi ở ô bên dưới.</p>
      <ul className="mt-3 grid grid-cols-2 gap-2" aria-label="Gợi ý nhanh">
        {actions.map((action, index) => {
          const Icon = actionIcon(action.type);
          return (
            <li key={action.label} className="kun-pop" style={{ animationDelay: `${index * 60}ms` }}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(action)}
                className="flex h-full min-h-24 w-full flex-col items-start gap-2 rounded-xl border border-[var(--public-border)] bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-[var(--public-primary)] hover:bg-[var(--public-primary-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] disabled:opacity-60 motion-reduce:transform-none"
              >
                <Icon className="h-5 w-5 text-[var(--public-primary)]" aria-hidden="true" />
                <span className="text-sm font-medium leading-snug text-[var(--public-ink)]">{action.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-auto flex flex-wrap items-center gap-1.5 pt-4 text-sm text-[var(--public-text-soft)]">
        <Phone className="h-4 w-4 text-[var(--public-danger)]" aria-hidden="true" />
        Trường hợp cấp cứu, gọi <a href="tel:115" className="font-semibold text-[var(--public-danger)] underline underline-offset-4">115</a>
      </p>
    </div>
  );
}
