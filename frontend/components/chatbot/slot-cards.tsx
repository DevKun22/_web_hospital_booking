import { ChevronRight, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EntityMark } from "@/components/public/entity-mark";
import { SmartImage } from "@/components/ui/smart-image";
import { buildBrowseBookingHref, formatChatbotDate } from "@/lib/chatbot-ui";
import { formatCurrency } from "@/lib/format";
import type { ChatBookingDraft, ChatbotResultGroup, ChatbotResultItem, ChatbotSuggestedAction } from "@/lib/types";

type SlotItem = Extract<ChatbotResultItem, { type: "slot" }>;

/** Số giờ hiện sẵn trên mỗi thẻ; máy chủ xếp các giờ đáng chọn nhất lên đầu. */
const PREVIEW = 3;

type CommonProps = {
  browseAction?: ChatbotSuggestedAction;
  selectedSlotId?: string;
  disabled?: boolean;
  onAction: (action: ChatbotSuggestedAction) => void;
};

/** Một bác sĩ trong một ngày: bấm phần tên để xem cả lịch, bấm giờ để chọn, "Xem thêm" mở các giờ còn lại ngay trong thẻ. */
function SlotCard({ slots, showDepartment, showDate, startOnly, browseAction, selectedSlotId, disabled, onAction }: CommonProps & {
  slots: SlotItem[];
  showDepartment: boolean;
  showDate: boolean;
  startOnly: boolean;
}) {
  const [open, setOpen] = useState(false);
  const first = slots[0];
  const name = first.doctorName || "Bác sĩ phù hợp";
  const preview = slots.slice(0, PREVIEW);
  const hidden = slots.length - preview.length;
  // Giờ đang chọn nằm trong phần ẩn thì mở thẻ để thấy lựa chọn của mình.
  const expanded = open || slots.slice(PREVIEW).some((slot) => slot.id === selectedSlotId);
  const shown = expanded ? [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime)) : preview;
  const facts = [first.experience ? `${first.experience} năm kinh nghiệm` : null, first.consultationFee ? `Phí khám ${formatCurrency(first.consultationFee)}` : null];
  const place = [showDepartment ? first.departmentName : null, showDate ? formatChatbotDate(first.date) : null].filter(Boolean).join(" · ");

  return (
    <article className="kun-pop rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5">
      <Link
        href={buildBrowseBookingHref({
          ...(browseAction?.payload?.prefill as Partial<ChatBookingDraft> | undefined),
          ...(first.departmentId ? { departmentId: first.departmentId } : {}),
          doctorId: first.doctorId,
          date: first.date,
        })}
        aria-label={`Xem lịch ${name} ngày ${formatChatbotDate(first.date)}`}
        className="flex min-h-11 items-center gap-2.5 rounded-md hover:bg-[var(--primary-soft)]"
      >
        <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md">
          {first.avatar ? (
            <SmartImage src={first.avatar} widths={[80, 160]} sizes="44px" alt="" width={44} height={44} className="h-full w-full object-cover object-top" />
          ) : (
            <EntityMark name={name} className="text-sm" />
          )}
        </span>
        <span className="min-w-0 flex-1 text-xs leading-5 text-[var(--text-muted)]">
          <span className="line-clamp-2 text-sm font-semibold leading-5 text-[var(--foreground)]">{name}</span>
          {place ? <span className="block">{place}</span> : null}
          <span className="flex flex-wrap gap-x-2">
            {first.rating?.count ? (
              <span className="whitespace-nowrap">
                <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px fill-[var(--public-warning)] text-[var(--public-warning)]" aria-hidden="true" />
                {first.rating.average.toFixed(1).replace(".", ",")}
                <span className="sr-only"> sao</span> ({first.rating.count})
              </span>
            ) : null}
            {facts.filter(Boolean).map((fact) => <span key={fact} className="whitespace-nowrap">{fact}</span>)}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        {shown.map((slot) => {
          const selected = slot.id === selectedSlotId;
          return (
            <button
              key={slot.id}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              aria-label={`Chọn khung giờ ${slot.startTime} đến ${slot.endTime}`}
              onClick={() => onAction({
                type: "VIEW_AVAILABLE_SLOTS",
                label: `${formatChatbotDate(slot.date)} ${slot.startTime}-${slot.endTime}`,
                payload: { doctorId: slot.doctorId, date: slot.date, timeSlotId: slot.id },
              })}
              className={`inline-flex min-h-11 min-w-14 items-center justify-center whitespace-nowrap rounded-md border px-2 tabular-nums text-[var(--primary)] transition disabled:opacity-60 ${
                selected
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] ring-1 ring-[var(--primary)]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]"
              }`}
            >
              {startOnly ? slot.startTime : `${slot.startTime}-${slot.endTime}`}
            </button>
          );
        })}
        {hidden > 0 && !expanded ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Xem thêm ${hidden} khung giờ của ${name}`}
            className="inline-flex min-h-11 min-w-14 flex-col items-center justify-center whitespace-nowrap rounded-md bg-[var(--primary-soft)] px-1.5 text-[11px] leading-4 text-[var(--primary)] hover:brightness-95"
          >
            <span>Xem thêm</span>
            <span>(+{hidden})</span>
          </button>
        ) : null}
      </div>
    </article>
  );
}

export function SlotCards({ group, ...common }: CommonProps & { group: ChatbotResultGroup }) {
  const cards = new Map<string, SlotItem[]>();
  for (const item of group.items) {
    if (item.type !== "slot") continue;
    const key = `${item.date}|${item.doctorId}`;
    cards.set(key, [...(cards.get(key) ?? []), item]);
  }
  const list = [...cards.values()];
  const firsts = list.map(([first]) => first);
  // Khoa và ngày giống nhau đã ghi ở đầu nhóm; chỉ ghi trong từng thẻ khi các thẻ khác nhau.
  const varies = (field: "departmentName" | "date") => new Set(firsts.map((slot) => slot[field])).size > 1;

  return (
    <div className="space-y-2">
      {list.map((slots) => (
        <SlotCard
          key={`${slots[0].date}-${slots[0].doctorId}`}
          slots={slots}
          showDepartment={varies("departmentName")}
          showDate={varies("date")}
          startOnly={Boolean(group.slotMinutes)}
          {...common}
        />
      ))}
    </div>
  );
}
