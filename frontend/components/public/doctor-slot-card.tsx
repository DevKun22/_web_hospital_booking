"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ChevronDown, Loader2 } from "lucide-react";
import { MonthCalendar } from "@/features/booking/components/month-calendar";
import { SlotPicker } from "@/features/booking/components/slot-picker";
import { addDays } from "@/features/booking/dates";
import { useBookingWindow } from "@/lib/booking-window";
import { formatVietnamDate } from "@/lib/date";
import { formatWeekdayDate } from "@/lib/format";
import { buildBookingHref } from "@/lib/chatbot-ui";
import { type PublicSlot, usePublicAvailableDates, usePublicAvailableSlots } from "@/lib/public-slots-query";
import { isSharedSlot, slotHours } from "@/lib/slot-seat";
import type { DoctorProfile } from "@/lib/types";

const formatQuickDate = (value: string, today: string, tomorrow: string) => {
  if (value === today) return "Hôm nay";
  if (value === tomorrow) return "Ngày mai";
  return formatVietnamDate(value).slice(0, 5);
};

// Thẻ "Lịch trống" ở trang bác sĩ: bảng lịch tháng chọn ngày, khung giờ theo buổi và nút đặt lịch mang theo giờ đã chọn.
// Máy tính: thẻ dính theo trang; màn hình thấp thì phần giờ cuộn bên trong để nút đặt lịch luôn thấy được.
export function DoctorSlotCard({ doctor, today, initialSlots }: { doctor: DoctorProfile; today: string; initialSlots: PublicSlot[] }) {
  const [picked, setPicked] = useState("");
  const [slotId, setSlotId] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const tomorrow = addDays(today, 1);
  const lastDate = useBookingWindow().data?.lastDate ?? addDays(today, 13);
  const openDates = usePublicAvailableDates({ doctorId: doctor.id, from: today, to: lastDate });
  const quickDates = openDates.isError ? [] : (openDates.data ?? []).slice(0, 3);
  // Chưa chọn ngày: hôm nay còn giờ thì giữ hôm nay, không thì nhảy tới ngày còn giờ gần nhất.
  const date = picked || (initialSlots.length ? today : openDates.data?.[0]?.date ?? today);
  const query = usePublicAvailableSlots({ doctorId: doctor.id, date });
  // Hôm nay dùng khung giờ máy chủ đã tải sẵn để không phải chờ.
  const slots = query.isError ? [] : query.data ?? (date === today ? initialSlots : []);
  const findingNearest = !picked && !initialSlots.length && openDates.isLoading;
  const loading = findingNearest || (query.isLoading && !slots.length);
  const dateInWindow = date >= today && date <= lastDate;
  const selected = dateInWindow ? slots.find((slot) => slot.id === slotId && slot.date.slice(0, 10) === date) : undefined;
  const bookingHref = buildBookingHref({
    departmentId: doctor.department.id,
    doctorId: doctor.id,
    date: dateInWindow && (picked || selected) ? date : undefined,
    timeSlotId: selected?.id,
  });

  const pickDate = (next: string) => {
    setPicked(next);
    setSlotId("");
    setCalendarOpen(false);
  };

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
      {quickDates.length > 1 ? (
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Chọn nhanh ngày còn lịch">
          {quickDates.map((item) => {
            const active = item.date === date;
            return (
              <button
                key={item.date}
                type="button"
                onClick={() => pickDate(item.date)}
                aria-pressed={active}
                className={`min-h-11 rounded-lg border px-2.5 text-xs font-medium transition ${active ? "border-[var(--public-primary)] bg-[var(--public-primary-soft)] font-semibold text-[var(--public-primary-dark)]" : "border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-text-soft)] hover:border-[var(--public-primary)]"}`}
              >
                {formatQuickDate(item.date, today, tomorrow)}
              </button>
            );
          })}
        </div>
      ) : null}
      {openDates.isError ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm" role="status">
          <span>Chưa tải được ngày còn lịch.</span>
          <button type="button" disabled={openDates.isFetching} onClick={() => void openDates.refetch()} className="min-h-11 font-semibold text-[var(--public-primary)] underline">Tải lại ngày</button>
        </div>
      ) : null}
      {calendarOpen ? (
        <div id="doctor-calendar" className="header-menu-in mt-2 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-2">
          <MonthCalendar doctorId={doctor.id} today={today} value={date} onChange={pickDate} requireAvailability />
        </div>
      ) : null}

      <div className="mt-3 border-t border-[var(--public-divider)] pt-3 lg:min-h-32 lg:flex-1 lg:overflow-y-auto" aria-live="polite">
        {slots.length ? <p className="text-sm font-semibold">{slots.length} {slots.some(isSharedSlot) ? "khung giờ còn chỗ" : "giờ trống"}</p> : null}
        <div className="mt-2">
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-[var(--public-muted)]" role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{findingNearest ? "Đang tìm ngày có lịch trống" : "Đang tải khung giờ"}</p>
          ) : query.isError ? (
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <p role="alert" className="text-[var(--public-danger)]">Không xác nhận được các khung giờ hiện tại.</p>
              <button type="button" disabled={query.isFetching} onClick={() => { setSlotId(""); void query.refetch(); }} className="min-h-11 font-semibold text-[var(--public-primary)] underline">Tải lại giờ</button>
            </div>
          ) : slots.length ? (
            <>
              <SlotPicker slots={slots} selectedId={selected?.id ?? ""} columns={4} onPick={(slot) => setSlotId(slot.id === slotId ? "" : slot.id)} />
              {selected?.facility ? <p className="mt-2 text-sm text-[var(--public-text-soft)]"><strong>{selected.facility.name}</strong>{selected.facility.address ? ` · ${selected.facility.address}` : ""}</p> : null}
            </>
          ) : (
            <p className="rounded-lg border border-dashed border-[var(--public-border)] px-3 py-3 text-sm text-[var(--public-muted)]">Ngày này chưa có khung giờ trống. Chọn ngày khác.</p>
          )}
        </div>
      </div>

      <Link href={bookingHref} className="public-button-primary mt-3 inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-lg px-4 text-base font-semibold">
        {selected ? `Đặt lịch ${slotHours(selected)}, ${formatVietnamDate(selected.date).slice(0, 5)}` : "Đặt lịch với bác sĩ này"}
      </Link>
    </aside>
  );
}
