"use client";

import { Loader2 } from "lucide-react";
import { groupSlotsByPeriod } from "@/features/booking/dates";
import { MonthCalendar } from "@/features/booking/components/month-calendar";
import { SlotPicker } from "@/features/booking/components/slot-picker";
import { StepFrame } from "@/features/booking/components/step-frame";
import { todayInVietnam } from "@/features/booking/model";
import type { BookingFlow } from "@/features/booking/use-booking-flow";
import { formatVietnamDate, getVietnamTimeInput } from "@/lib/date";
import { nextSeatText, slotHours } from "@/lib/slot-seat";

// Bước chọn ngày và giờ: bảng lịch tháng (chấm xanh là ngày còn giờ) ở trái, khung giờ của ngày đang chọn ở phải;
// điện thoại xếp dọc. Giờ đã chọn nền xanh có dấu tích, bấm giờ khác để đổi.
export function ScheduleStep({ flow }: { flow: BookingFlow }) {
  const { state, dispatch, slots: allSlots, slotsLoading, checkingKunSlot } = flow;
  const { selection, draft } = state;
  const periodLabel = draft.timePeriod && { MORNING: "Buổi sáng", AFTERNOON: "Buổi chiều", EVENING: "Buổi tối" }[draft.timePeriod];
  const slots = allSlots.filter(({ startTime }) => {
    if (draft.timePeriod === "MORNING") return startTime < "12:00";
    if (draft.timePeriod === "AFTERNOON") return startTime >= "12:00" && startTime < "18:00";
    if (draft.timePeriod === "EVENING") return startTime >= "18:00";
    return true;
  });
  const today = todayInVietnam();
  const groups = groupSlotsByPeriod(slots);
  const chosen = slots.find((slot) => slot.id === draft.timeSlotId);
  const pickDate = (value: string) => dispatch({ type: "draft_changed", patch: { date: value, timeSlotId: "" } });

  return (
    <StepFrame error={state.stepError} title="Chọn ngày và giờ khám" description={selection.followUpRecordId ? "Lịch tái khám theo lời hẹn của bác sĩ. Ngày hẹn đã mở sẵn, bạn đổi được nếu cần." : "Chỉ hiển thị khung giờ còn trống của bác sĩ đã chọn. Giờ theo múi giờ Việt Nam."}>
      {!selection.doctorId ? (
        <EmptyNote>Chọn bác sĩ ở bước trước để xem lịch.</EmptyNote>
      ) : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <p className="mb-2 text-sm font-semibold text-[var(--public-ink)]">Ngày khám</p>
            <MonthCalendar doctorId={selection.doctorId} today={today} value={draft.date} onChange={pickDate} />
          </div>

          <div aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[var(--public-ink)]">{draft.date ? `Giờ trống ngày ${formatVietnamDate(draft.date)}` : "Khung giờ trống"}</p>
              {slotsLoading || checkingKunSlot ? (
                <span className="inline-flex items-center gap-1 text-sm text-[var(--public-muted)]" role="status">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {checkingKunSlot ? "Đang kiểm tra giờ đã chọn" : "Đang tải"}
                </span>
              ) : null}
            </div>
            {periodLabel ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
                <span>{periodLabel}</span>
                <button type="button" onClick={() => dispatch({ type: "draft_changed", patch: { timePeriod: undefined } })} className="min-h-11 font-semibold text-[var(--public-primary)] underline">Xem mọi giờ</button>
              </div>
            ) : null}

            {!draft.date ? (
              <EmptyNote>Chọn một ngày trên lịch để xem giờ trống.</EmptyNote>
            ) : state.kunSlotCheckFailed ? (
              <div>
                <EmptyNote>Chưa kiểm tra được giờ đã chọn. Vui lòng thử lại hoặc chọn ngày khác.</EmptyNote>
                <button type="button" className="mt-2 min-h-11 font-semibold text-[var(--public-primary)] underline" onClick={() => dispatch({ type: "kun_slot_retry" })}>Thử kiểm tra lại</button>
              </div>
            ) : slotsLoading || checkingKunSlot ? (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {Array.from({ length: 6 }).map((_, index) => (
                  <span key={index} className="skeleton-shimmer h-11 rounded-lg" />
                ))}
              </div>
            ) : groups.length ? (
              <div className="mt-2 space-y-4">
                <SlotPicker slots={slots} selectedId={draft.timeSlotId} onPick={(slot) => dispatch({ type: "slot_chosen", slot })} />
                <p className="text-sm text-[var(--public-text-soft)]">
                  {chosen ? <>Đã chọn <strong className="font-semibold tabular-nums text-[var(--public-ink)]">{slotHours(chosen)}</strong>{nextSeatText(chosen) ? `: ${nextSeatText(chosen)}` : ""}. Bấm giờ khác để đổi.</> : "Bấm vào một giờ để chọn."}
                </p>
              </div>
            ) : (
              <EmptyNote>
                {periodLabel && allSlots.length ? "Buổi này không còn giờ trống. Chọn “Xem mọi giờ” để xem các giờ khác." : draft.date === today
                  ? `Hôm nay không còn khung giờ nào sau ${getVietnamTimeInput()}. Hãy chọn ngày khác.`
                  : `Ngày ${formatVietnamDate(draft.date)} chưa có khung giờ trống. Hãy chọn ngày khác hoặc đổi bác sĩ.`}
              </EmptyNote>
            )}
          </div>
        </div>
      )}
    </StepFrame>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 rounded-lg border border-dashed border-[var(--public-border)] px-3 py-3 text-sm leading-6 text-[var(--public-muted)]">{children}</p>;
}
