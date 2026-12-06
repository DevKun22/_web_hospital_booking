"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ChevronDown, Loader2 } from "lucide-react";
import { MonthCalendar } from "@/features/booking/components/month-calendar";
import { SlotPicker } from "@/features/booking/components/slot-picker";
import { addDays } from "@/features/booking/dates";
import { useBookingWindow } from "@/lib/booking-window";
import { formatWeekdayDate } from "@/lib/format";
import { type PublicSlot, usePublicAvailableDates, usePublicAvailableSlots } from "@/lib/public-slots-query";
import type { DoctorProfile } from "@/lib/types";

const dateOnly = (value: string) => value.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || value;
const formatTime = (value: string) => value.slice(0, 5);

// Thẻ "Lịch trống" ở trang bác sĩ: bảng lịch tháng chọn ngày, khung giờ theo buổi và nút đặt lịch mang theo giờ đã chọn.
// Máy tính: thẻ dính theo trang; màn hình thấp thì phần giờ cuộn bên trong để nút đặt lịch luôn thấy được.
export function DoctorSlotCard({ doctor, today, initialSlots }: { doctor: DoctorProfile; today: string; initialSlots: PublicSlot[] }) {
  const [picked, setPicked] = useState("");
  const [slotId, setSlotId] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const lastDate = useBookingWindow().data?.lastDate ?? addDays(today, 13);
  const openDates = usePublicAvailableDates({ doctorId: doctor.id, from: today, to: lastDate });
  // Chưa chọn ngày: hôm nay còn giờ thì giữ hôm nay, không thì nhảy tới ngày còn giờ gần nhất.
  const date = picked || (initialSlots.length ? today : openDates.data?.[0]?.date ?? today);
  const query = usePublicAvailableSlots({ doctorId: doctor.id, date });
  // Hôm nay dùng khung giờ máy chủ đã tải sẵn để không phải chờ.
  const slots = query.data ?? (date === today ? initialSlots : []);
  const loading = query.isLoading && !slots.length;
  const selected = slots.find((slot) => slot.id === slotId);
  const bookingUrl = `/dat-lich?departmentId=${doctor.department.id}&doctorId=${doctor.id}`;
  // Chọn giờ rồi mới bấm Đặt lịch: giờ đã chọn được mang sang bước đặt, người khám vẫn đổi được sang giờ hoặc ngày khác.
  const bookingHref = selected ? `${bookingUrl}&date=${dateOnly(selected.date)}&timeSlotId=${selected.id}` : bookingUrl;

  return (
    <aside id="lich-trong" aria-label="Đặt lịch với bác sĩ" className="h-fit rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4 lg:sticky lg:top-28 lg:flex lg:max-h-[calc(100dvh-8rem)] lg:flex-col lg:overflow-y-auto">
      <h2 className="text-lg font-semibold">Lịch trống</h2>
      <button
        type="button"
        onClick={() => setCalendarOpen((open) => !open)}
        aria-expanded={calendarOpen}
        aria-controls="doctor-calendar"
        className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] px-3 text-left transition hover:border-[var(--public-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)]"
      >
        <CalendarDays className="h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-[var(--public-muted)]">Ngày khám</span>
          <span className="block truncate text-sm font-semibold">{formatWeekdayDate(date)}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--public-muted)] transition-transform motion-reduce:transition-none ${calendarOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {calendarOpen ? (
        <div id="doctor-calendar" className="header-menu-in mt-2 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-2">
          <MonthCalendar doctorId={doctor.id} today={today} value={date} onChange={(next) => { setPicked(next); setSlotId(""); setCalendarOpen(false); }} />
        </div>
      ) : null}

      <div className="mt-3 border-t border-[var(--public-divider)] pt-3 lg:min-h-32 lg:flex-1 lg:overflow-y-auto" aria-live="polite">
        {slots.length ? <p className="text-sm font-semibold">{slots.length} giờ trống</p> : null}
        <div className="mt-2">
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-[var(--public-muted)]" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Đang tải khung giờ</p>
          ) : query.isError && !slots.length ? (
            <p role="alert" className="text-sm text-[var(--public-danger)]">Không tải được khung giờ. Thử lại sau.</p>
          ) : slots.length ? (
            <SlotPicker slots={slots} selectedId={slotId} columns={4} onPick={(slot) => setSlotId(slot.id === slotId ? "" : slot.id)} />
          ) : (
            <p className="rounded-lg border border-dashed border-[var(--public-border)] px-3 py-3 text-sm text-[var(--public-muted)]">Ngày này chưa có khung giờ trống. Chọn ngày khác.</p>
          )}
        </div>
      </div>

      <Link href={bookingHref} className="public-button-primary mt-3 inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-lg px-4 text-base font-semibold">
        {selected ? `Đặt lịch ${formatTime(selected.startTime)}, ${dateOnly(selected.date).slice(8, 10)}/${dateOnly(selected.date).slice(5, 7)}` : "Đặt lịch với bác sĩ này"}
      </Link>
    </aside>
  );
}
