import { isOverdueAppointment } from "@/lib/appointment-time";
import { appointmentStatusDisplay } from "@/lib/patient-status";
import {
  CalendarDays,
  Clock,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { CatalogCard, type CatalogItem } from "@/components/chatbot/catalog-card";
import { RECORD_PAGES, RecordCard, type RecordItem } from "@/components/chatbot/record-card";
import { buildBrowseBookingHref, formatChatbotDate, withTab } from "@/lib/chatbot-ui";
import type {
  ChatBookingDraft,
  ChatbotResultGroup,
  ChatbotResultItem,
  ChatbotSuggestedAction,
} from "@/lib/types";

type ChatbotResultCardsProps = {
  groups?: ChatbotResultGroup[];
  actions?: ChatbotSuggestedAction[];
  /** Khung giờ người dùng đang chọn, để đánh dấu trong danh sách. */
  selectedSlotId?: string;
  disabled?: boolean;
  onAction: (action: ChatbotSuggestedAction) => void;
};

type SlotItem = Extract<ChatbotResultItem, { type: "slot" }>;
type AppointmentItem = Extract<ChatbotResultItem, { type: "appointment" }>;

/** Trang danh sách đầy đủ của nhóm đang xem. */
const listPageOf = (group: ChatbotResultGroup) => {
  if (group.type === "departments") return { href: "/chuyen-khoa", noun: "chuyên khoa" };
  if (group.type === "packages") return { href: "/goi-kham", noun: "gói khám" };
  if (group.type === "doctors") return { href: "/bac-si", noun: "bác sĩ" };
  if (group.type === "articles") return { href: "/kien-thuc", noun: "bài viết" };
  const first = group.items[0];
  return first?.type === "record" ? { href: withTab(RECORD_PAGES[first.kind].list, group.viewAll?.tab), noun: "mục" } : null;
};

/** Thẻ lịch hẹn của chính người dùng: chỉ để nhận ra lịch; hủy hay xem chi tiết đi qua nút gợi ý và trang lịch hẹn. */
function AppointmentCard({ item }: { item: AppointmentItem }) {
  const cancelled = item.status.startsWith("CANCELLED");
  return (
    <article className="kun-pop rounded-md border border-[var(--border)] bg-[var(--surface-soft)] p-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <p className="min-w-0 truncate text-xs font-semibold text-[var(--foreground)]">{item.bookingCode}</p>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            cancelled ? "bg-[var(--danger-soft)] text-[var(--destructive)]" : "bg-[var(--primary-soft)] text-[var(--primary)]"
          }`}
        >
          {appointmentStatusDisplay(item.status, isOverdueAppointment(item)).label}
        </span>
      </div>
      <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
        <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {formatChatbotDate(item.date)} · {item.startTime}–{item.endTime}
      </p>
      {item.doctorName || item.departmentName ? (
        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <Stethoscope className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{[item.doctorName, item.departmentName].filter(Boolean).join(" · ")}</span>
        </p>
      ) : null}
    </article>
  );
}


const slotAction = (item: SlotItem): ChatbotSuggestedAction => ({
  type: "VIEW_AVAILABLE_SLOTS",
  label: `${formatChatbotDate(item.date)} ${item.startTime}-${item.endTime}`,
  payload: { doctorId: item.doctorId, date: item.date, timeSlotId: item.id },
});

const groupSlots = (items: SlotItem[]) => {
  const groups = new Map<
    string,
    {
      date: string;
      doctorId: string;
      doctorName?: string;
      departmentName?: string;
      slots: SlotItem[];
    }
  >();

  for (const slot of items) {
    const key = `${slot.date}|${slot.doctorId}`;
    const current = groups.get(key);

    if (current) {
      current.slots.push(slot);
      continue;
    }

    groups.set(key, {
      date: slot.date,
      doctorId: slot.doctorId,
      doctorName: slot.doctorName,
      departmentName: slot.departmentName,
      slots: [slot],
    });
  }

  return Array.from(groups.values());
};

function SlotResults({
  items,
  browseAction,
  selectedSlotId,
  disabled,
  onAction,
}: {
  items: SlotItem[];
  browseAction?: ChatbotSuggestedAction;
  selectedSlotId?: string;
  disabled?: boolean;
  onAction: (action: ChatbotSuggestedAction) => void;
}) {
  return (
    <div className="space-y-2">
      {groupSlots(items).map((group) => (
        <article
          key={`${group.date}-${group.doctorId}`}
          className="rounded-md border border-[var(--border)] bg-[var(--surface-soft)] p-2.5"
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--foreground)]">
              {group.doctorName || "Bác sĩ phù hợp"}
            </p>
            {group.departmentName ? (
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {group.departmentName}
              </p>
            ) : null}
            <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-soft)]">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {formatChatbotDate(group.date)}
            </p>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {group.slots.map((slot) => {
              const action = slotAction(slot);
              const selected = slot.id === selectedSlotId;

              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => onAction(action)}
                  className={`kun-pop inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold transition disabled:opacity-60 ${
                    selected
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] ring-1 ring-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]"
                  }`}
                  aria-label={`Chọn khung giờ ${slot.startTime} đến ${slot.endTime}`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {slot.startTime}-{slot.endTime}
                  </span>
                </button>
              );
            })}
            <Link
              href={buildBrowseBookingHref({
                ...(browseAction?.payload?.prefill as Partial<ChatBookingDraft> | undefined),
                ...(group.slots[0].departmentId ? { departmentId: group.slots[0].departmentId } : {}),
                doctorId: group.doctorId,
                date: group.date,
              })}
              className="inline-flex min-h-11 items-center whitespace-nowrap px-2 text-xs font-semibold text-[var(--primary)] underline underline-offset-4"
              aria-label={`Xem lịch ${group.doctorName || "bác sĩ"} ngày ${formatChatbotDate(group.date)}`}
            >
              Xem lịch bác sĩ
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

export function ChatbotResultCards({
  groups,
  actions,
  selectedSlotId,
  disabled,
  onAction,
}: ChatbotResultCardsProps) {
  if (!groups?.length) return null;
  const browseAction = actions?.find((action) => action.type === "START_BOOKING" && action.payload?.browseSlots === true);

  return (
    <div className="mt-3 space-y-3">
      {groups.map((group, groupIndex) => {
        if (!group.items.length) return null;

        const slotItems = group.items.filter(
          (item): item is SlotItem => item.type === "slot",
        );
        const appointmentItems = group.items.filter((item): item is AppointmentItem => item.type === "appointment");
        const regularItems = group.items.filter(
          (item): item is CatalogItem => item.type !== "slot" && item.type !== "appointment" && item.type !== "record",
        );
        const recordItems = group.items.filter((item): item is RecordItem => item.type === "record");
        const listPage = group.type !== "slots" && group.total > group.items.length ? listPageOf(group) : null;

        return (
          <section key={`${group.type}-${groupIndex}`} className="space-y-2">
            <div>
              <p className="text-xs font-semibold text-[var(--foreground)]">
                {group.type === "slots" ? "Giờ khám gợi ý" : group.title}
              </p>
              {group.type !== "slots" && group.description ? (
                <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">
                  {group.description}
                </p>
              ) : null}
              {group.type === "slots" ? (
                <p className="mt-0.5 text-[11px] text-[var(--text-soft)]">
                  {[group.scopeLabel, `Đang gợi ý ${slotItems.length} khung giờ`].filter(Boolean).join(" · ")}
                </p>
              ) : null}
            </div>

            {slotItems.length ? (
              <SlotResults
                items={slotItems}
                browseAction={browseAction}
                selectedSlotId={selectedSlotId}
                disabled={disabled}
                onAction={onAction}
              />
            ) : null}

            {appointmentItems.length ? (
              <div className="space-y-2">
                {appointmentItems.map((item) => (
                  <AppointmentCard key={`appointment-${item.id}`} item={item} />
                ))}
              </div>
            ) : null}

            {recordItems.length ? (
              <div className="space-y-2">
                {recordItems.map((item) => (
                  <RecordCard key={`record-${item.id}-${item.title}`} item={item} />
                ))}
              </div>
            ) : null}

            {regularItems.length ? (
              <div className="space-y-2">
                {regularItems.map((item) => (
                  <CatalogCard
                    key={`${item.type}-${item.id}`}
                    item={item}
                    disabled={disabled}
                    onAction={onAction}
                  />
                ))}
              </div>
            ) : null}

            {listPage ? (
              <Link href={listPage.href} className="inline-flex min-h-11 items-center text-xs font-semibold text-[var(--primary)] underline underline-offset-4">
                {group.viewAll?.label ?? `Xem tất cả ${group.total} ${listPage.noun}`}
              </Link>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
