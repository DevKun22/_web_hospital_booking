import { groupSlotsByPeriod } from "@/features/booking/dates";
import { isSharedSlot, seatsLeftText, slotHours, slotLengthText } from "@/lib/slot-seat";
import type { BookingSlot } from "@/features/booking/model";

// Lưới giờ trống theo buổi, dùng chung cho đặt lịch, đổi lịch và trang bác sĩ. Mọi ô cùng cỡ: giờ bắt đầu và số chỗ;
// giờ kết thúc, số thứ tự do nơi dùng hiện khi đã chọn.
export function SlotPicker({ slots, selectedId, onPick }: { slots: BookingSlot[]; selectedId: string; onPick: (slot: BookingSlot) => void }) {
  return (
    <div className="space-y-4">
      {groupSlotsByPeriod(slots).map((group) => (
        <div key={group.key}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-sm font-semibold text-[var(--public-ink)]">{group.label}</p>
            <p className="text-xs text-[var(--public-muted)]">{slotLengthText(group.slots)}</p>
          </div>
          <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label={group.label}>
            {group.slots.map((slot) => {
              const selected = selectedId === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${slotHours(slot)}, ${seatsLeftText(slot)}`}
                  onClick={() => onPick(slot)}
                  className={`relative inline-flex min-h-11 flex-col items-center justify-center rounded-lg py-1.5 border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] ${
                    selected
                      ? "border-[var(--public-solid)] bg-[var(--public-solid)] text-[var(--public-on-solid)]"
                      : "border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] hover:border-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]"
                  }`}
                >
                  {slot.startTime.slice(0, 5)}
                  <span className={`text-xs font-normal ${selected ? "" : isSharedSlot(slot) && slot.remaining === 1 ? "text-[var(--public-warning)]" : "text-[var(--public-muted)]"}`}>{seatsLeftText(slot)}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
