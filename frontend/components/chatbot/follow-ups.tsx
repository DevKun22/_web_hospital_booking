import { ArrowRight, CalendarCheck, ClipboardList, LogIn, MessageCircleQuestion, Stethoscope, UserRound } from "lucide-react";
import type { ComponentType } from "react";
import type { ChatbotSuggestedAction } from "@/lib/types";

type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** Biểu tượng theo loại gợi ý: nhìn qua biết nút đưa tới việc gì (hỏi thêm, xem lịch, đặt lịch, gói khám...). */
const ICONS: Record<string, IconType> = {
  ASK_QUESTION: MessageCircleQuestion,
  VIEW_DEPARTMENTS: Stethoscope,
  VIEW_DEPARTMENT: Stethoscope,
  VIEW_DOCTOR: UserRound,
  VIEW_DOCTORS: UserRound,
  CHANGE_DOCTOR: UserRound,
  VIEW_PACKAGES: ClipboardList,
  VIEW_PACKAGE: ClipboardList,
  START_BOOKING: CalendarCheck,
  CHANGE_DATE: CalendarCheck,
  LOOKUP_APPOINTMENT: CalendarCheck,
  LOGIN_REQUIRED: LogIn,
};

const actionIcon = (type: string): IconType => ICONS[type] || ArrowRight;

type Props = {
  actions: ChatbotSuggestedAction[];
  disabled?: boolean;
  onPick: (action: ChatbotSuggestedAction) => void;
};

// Gợi ý bước tiếp theo nằm ngay dưới câu trả lời mà nó bám theo (không phải hàng cuộn ngang sát ô nhập), mỗi nút đủ lớn để bấm trên điện thoại.
export function FollowUps({ actions, disabled, onPick }: Props) {
  if (!actions.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Quý khách có thể hỏi tiếp">
      {actions.map((action, index) => {
        const Icon = actionIcon(action.type);
        return (
          <li key={`${action.type}-${action.label}-${index}`} className="kun-pop max-w-full" style={{ animationDelay: `${index * 60}ms` }}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(action)}
              className="flex min-h-11 items-center gap-2 rounded-full border border-[var(--public-primary)] bg-[var(--public-primary-soft)] px-3 py-2 text-left text-[13px] font-medium leading-snug text-[var(--public-primary-dark)] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] disabled:opacity-60"
            >
              <Icon className="h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
              <span className="min-w-0 flex-1">{action.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
