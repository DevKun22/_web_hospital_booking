import { isOverdueAppointment } from "@/lib/appointment-time";
import { appointmentStatusDisplay } from "@/lib/patient-status";
import {
  CalendarDays,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { CatalogCard, type CatalogItem } from "@/components/chatbot/catalog-card";
import { RECORD_PAGES, RecordCard, type RecordItem } from "@/components/chatbot/record-card";
import { SlotCards } from "@/components/chatbot/slot-cards";
import { formatChatbotDate, withTab } from "@/lib/chatbot-ui";
import type {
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

type AppointmentItem = Extract<ChatbotResultItem, { type: "appointment" }>;

/** Trang danh sách đầy đủ của nhóm đang xem. */
const listPageOf = (group: ChatbotResultGroup) => {
  if (group.type === "departments") return { href: "/chuyen-khoa", noun: "chuyên khoa" };
  const department = group.viewAll?.departmentId ? encodeURIComponent(group.viewAll.departmentId) : null;
  if (group.type === "packages") return { href: `/goi-kham${department ? `?chuyen-khoa=${department}` : ""}`, noun: "gói khám" };
  if (group.type === "doctors") return { href: `/bac-si${department ? `?departmentId=${department}` : ""}`, noun: "bác sĩ" };
  if (group.type === "appointments") return { href: RECORD_PAGES.appointment.list, noun: "lịch hẹn" };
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

        const isSlots = group.type === "slots";
        const appointmentItems = group.items.filter((item): item is AppointmentItem => item.type === "appointment");
        const regularItems = group.items.filter(
          (item): item is CatalogItem => item.type !== "slot" && item.type !== "appointment" && item.type !== "record",
        );
        const recordItems = group.items.filter((item): item is RecordItem => item.type === "record");
        const listPage = !isSlots && group.total > group.items.length ? listPageOf(group) : null;

        return (
          <section key={`${group.type}-${groupIndex}`} className="space-y-2">
            <div>
              <p className="text-xs font-semibold text-[var(--foreground)]">
                {group.title}
              </p>
              {group.description ? (
                <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">
                  {group.description}
                </p>
              ) : null}
              {isSlots ? (
                <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-soft)]">
                  {[group.scopeLabel, group.slotMinutes ? `Mỗi lượt khám ${group.slotMinutes} phút` : null].filter(Boolean).join(" · ")}
                </p>
              ) : null}
            </div>

            {isSlots ? (
              <SlotCards
                group={group}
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
