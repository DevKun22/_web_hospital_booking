import { Check } from "lucide-react";
import { groupSlotsByPeriod } from "@/features/booking/dates";
import { isSharedSlot, seatsLeftText, slotHours } from "@/lib/slot-seat";
import type { BookingSlot } from "@/features/booking/model";

// Lưới giờ trống theo buổi, dùng chung cho đặt lịch, đổi lịch và trang bác sĩ. Giờ đã chọn nền xanh có dấu tích.
// Khung nhận nhiều người hiện cả giờ kết thúc và số chỗ còn lại nên xếp thưa hơn.
export function SlotPicker({ slots, selectedId, onPick, columns = 3 }: { slots: BookingSlot[]; selectedId: string; onPick: (slot: BookingSlot) => void; columns?: 3 | 4 }) {
  const shared = slots.some(isSharedSlot);
  return (
    <div className="space-y-4">
      {groupSlotsByPeriod(slots).map((group) => (
        <div key={group.key}>
          <p className="text-sm font-medium text-[var(--public-muted)]">{group.label}</p>
          <div className={`mt-1.5 grid gap-2 ${shared ? "grid-cols-2" : columns === 4 ? "grid-cols-4" : "grid-cols-3"}`} role="radiogroup" aria-label={group.label}>
            {group.slots.map((slot) => {
              const selected = selectedId === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onPick(slot)}
                  className={`relative inline-flex min-h-11 flex-col items-center justify-center rounded-lg py-1.5 border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] ${
                    selected
                      ? "border-[var(--public-solid)] bg-[var(--public-solid)] text-[var(--public-on-solid)]"
                      : "border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] hover:border-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]"
                  }`}
                >
                  {selected && columns === 3 && !shared ? <Check className="absolute left-2 h-4 w-4" aria-hidden="true" /> : null}
                  {slotHours(slot)}
                  {isSharedSlot(slot) ? <span className={`text-xs font-normal ${selected ? "" : "text-[var(--public-muted)]"}`}>{seatsLeftText(slot)}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
