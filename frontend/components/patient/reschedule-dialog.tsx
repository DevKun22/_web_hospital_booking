"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Loader2, X } from "lucide-react";
import { downloadCalendarFile } from "@/features/booking/calendar";
import { DialogError } from "@/features/booking/components/dialog-error";
import { MonthCalendar } from "@/features/booking/components/month-calendar";
import { SlotPicker } from "@/features/booking/components/slot-picker";
import type { BookingSlot } from "@/features/booking/model";
import { todayInVietnam } from "@/features/booking/model";
import { useRescheduleAppointment } from "@/features/portal/hooks";
import { doctorLine } from "@/components/patient/appointment-parts";
import { formatWeekdayDate } from "@/lib/format";
import type { PatientAppointment } from "@/lib/patient-portal-types";
import { usePublicAvailableSlots } from "@/lib/public-slots-query";
import { nextSeatText, queueText, slotHours } from "@/lib/slot-seat";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useDialogHistory } from "@/lib/use-dialog-history";

type Step = "pick" | "confirm" | "done";

const when = (time: string, date: string) => `${time.slice(0, 5)}, ${formatWeekdayDate(date)}`;

// Người khám tự đổi giờ với cùng bác sĩ: chọn giờ mới, đối chiếu giờ cũ và mới, rồi kết quả. Phí giữ nguyên, lịch mới có mã mới.
export function RescheduleDialog({ appointment, onClose }: { appointment: PatientAppointment; onClose: () => void }) {
  // Giữ bản lịch lúc mở: sau khi đổi, dữ liệu trang phía sau đã chuyển sang "Đã đổi lịch".
  const [current] = useState(appointment);
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const today = todayInVietnam();
  const [step, setStep] = useState<Step>("pick");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<BookingSlot | null>(null);
  const [reason, setReason] = useState("");
  const slots = usePublicAvailableSlots({ doctorId: current.doctor.id, date });
  const reschedule = useRescheduleAppointment(current.id);
  const created = reschedule.data;

  const requestClose = useCallback(() => {
    if (reschedule.isPending) return true;
    if (step === "confirm") {
      setStep("pick");
      reschedule.reset();
      return true;
    }
    onClose();
    return false;
  }, [onClose, reschedule, step]);

  useDialogA11y(true, panel, requestClose, { lockScroll: "always" });
  useDialogHistory(true, requestClose);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  const submit = () => {
    if (!slot) return;
    reschedule.mutate(
      { timeSlotId: slot.id, reason: reason.trim() || undefined },
      {
        onSuccess: () => setStep("done"),
        // Giờ vừa bị người khác đặt hoặc không còn hợp lệ: tải lại danh sách để chọn giờ khác.
        onError: () => void slots.refetch(),
      },
    );
  };

  const error = reschedule.error instanceof Error ? reschedule.error.message : "";
  const newFacility = slot?.facility && slot.facility.name !== current.facility?.name ? slot.facility : null;
  const title = step === "pick" ? "Đổi lịch" : step === "confirm" ? "Kiểm tra giờ mới" : "Đã đổi lịch";
  const primary = "public-button-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold disabled:opacity-60";
  const secondary = "public-button-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold";

  return (
    <div
      className="public-site fixed inset-0 z-[var(--z-overlay)] flex items-end justify-center bg-[var(--scrim)] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (step === "pick" && event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} className="login-dialog-rise flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl border border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] shadow-2xl sm:rounded-3xl">
        <header className="flex items-center gap-3 border-b border-[var(--public-divider)] py-2 pl-5 pr-2 sm:pl-6">
          <h2 id={titleId} tabIndex={-1} className="min-w-0 flex-1 text-lg font-bold focus:outline-none">{title}</h2>
          <button type="button" onClick={onClose} disabled={reschedule.isPending} aria-label="Đóng" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
          {step === "pick" ? (
            <>
              <p className="text-sm text-[var(--public-text-soft)]">Đang đặt: <strong className="text-[var(--public-ink)]">{when(current.startTime, current.appointmentDate)}</strong> · {doctorLine(current)}</p>
              <MonthCalendar doctorId={current.doctor.id} today={today} value={date} onChange={(value) => { setDate(value); setSlot(null); }} />
              <div aria-live="polite">
                {!date ? (
                  <p className="text-sm text-[var(--public-muted)]">Chọn một ngày trên lịch để xem giờ trống.</p>
                ) : slots.isLoading ? (
                  <p className="flex items-center gap-2 text-sm text-[var(--public-muted)]" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải giờ trống...</p>
                ) : slots.data?.length ? (
                  <SlotPicker slots={slots.data} selectedId={slot?.id ?? ""} onPick={setSlot} />
                ) : (
                  <p className="text-sm text-[var(--public-muted)]">{slots.isError ? "Chưa tải được giờ trống. Hãy chọn lại ngày." : "Ngày này không còn giờ trống."}</p>
                )}
              </div>
              <label className="block text-sm font-semibold">
                Lý do đổi (không bắt buộc)
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={500} className="ui-field mt-1.5 w-full px-3 py-2 text-base font-normal sm:text-sm" />
              </label>
              <DialogError message={error} />
              <button type="button" disabled={!slot} onClick={() => { reschedule.reset(); setStep("confirm"); }} className={`${primary} w-full`}>Tiếp tục</button>
            </>
          ) : step === "confirm" && slot ? (
            <>
              <dl className="space-y-2 text-sm">
                <div className="rounded-lg border border-[var(--public-border)] p-3"><dt className="text-[var(--public-muted)]">Giờ cũ</dt><dd className="line-through">{when(current.startTime, current.appointmentDate)}</dd></div>
                <div className="rounded-lg border-2 border-[var(--public-primary)] p-3"><dt className="text-[var(--public-muted)]">Giờ mới</dt><dd className="text-base font-semibold">{slotHours(slot)}, {formatWeekdayDate(slot.date)}</dd>{nextSeatText(slot) ? <dd className="mt-0.5">Bạn sẽ là {nextSeatText(slot)}</dd> : null}</div>
              </dl>
              {newFacility ? <p className="rounded-lg bg-[var(--public-warning-soft)] px-3 py-2.5 text-sm text-[var(--public-warning)]">Giờ mới khám tại {newFacility.name}, {newFacility.address}.</p> : null}
              <p className="text-sm text-[var(--public-muted)]">Phí giữ nguyên. Lịch mới có mã mới.</p>
              <DialogError message={error} />
              <div className="flex flex-col gap-2">
                <button type="button" onClick={submit} disabled={reschedule.isPending} aria-busy={reschedule.isPending} className={primary}>
                  {reschedule.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  Đổi lịch
                </button>
                <button type="button" onClick={() => { reschedule.reset(); setStep("pick"); }} disabled={reschedule.isPending} className={secondary}>Chọn giờ khác</button>
              </div>
            </>
          ) : created ? (
            <div className="space-y-4" role="status">
              <div className="rounded-lg border border-[var(--public-border)] p-3">
                <p className="text-sm text-[var(--public-muted)]">Mã lịch mới</p>
                <p className="break-all font-mono text-lg font-semibold">{created.bookingCode}</p>
                <p className="mt-1 text-sm">{when(created.startTime, created.appointmentDate)} · {doctorLine(created)}</p>
                {queueText(created) ? <p className="mt-1 text-sm font-semibold">{queueText(created)}</p> : null}
              </div>
              <p className="text-sm text-[var(--public-muted)]">Email về giờ mới sẽ gửi tới bạn.</p>
              <div className="flex flex-col gap-2">
                <Link href={`/tai-khoan/lich-hen/${created.id}`} replace className={primary}>Xem lịch mới</Link>
                <button
                  type="button"
                  onClick={() => downloadCalendarFile({ code: created.bookingCode, date: created.appointmentDate, startTime: created.startTime, endTime: created.endTime, title: `Lịch khám với ${doctorLine(created)}`, location: created.facility ? `${created.facility.name}, ${created.facility.address}` : "" })}
                  className={secondary}
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  Thêm vào lịch
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
