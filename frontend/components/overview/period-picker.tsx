"use client";

import { useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Popover } from "radix-ui";
import { useDsRoot } from "@/components/ds/ds-root";
import { formatVietnamDate, getVietnamDateInput } from "@/lib/date";
import { monthDays, rangeName, rangePresets, shiftDay, shiftMonth, stepRange, type DayRange } from "@/lib/operations-overview";

/** Máy chủ nhận mỗi lần tối đa 366 ngày. */
const MAX_DAYS = 366;
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const ARROWS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
  const amount = ARROWS[event.key];
  if (!amount) return;
  const days = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
  const next = days[days.indexOf(document.activeElement as HTMLButtonElement) + amount];
  if (!next) return;
  event.preventDefault();
  next.focus();
};

/** Chọn kỳ xem số liệu: chọn nhanh một lần bấm, hoặc bấm ngày đầu rồi ngày cuối trên lịch; chọn xong là áp dụng. */
export function PeriodPicker({ value, onChange }: { value: DayRange; onChange: (range: DayRange) => void }) {
  const container = useDsRoot();
  const today = getVietnamDateInput();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.to.slice(0, 7));
  const [first, setFirst] = useState<string | null>(null);

  const name = rangeName(value, today);
  const dates = value.from === value.to ? formatVietnamDate(value.from) : `${formatVietnamDate(value.from).slice(0, 5)} – ${formatVietnamDate(value.to)}`;
  const previous = stepRange(value, -1, today);
  const next = stepRange(value, 1, today);
  const { blanks, days } = monthDays(month);
  const shown = first ? { from: first, to: first } : value;

  const apply = (range: DayRange) => {
    onChange(range);
    setFirst(null);
    setOpen(false);
  };
  const pick = (day: string) => {
    if (!first) return setFirst(day);
    apply(day < first ? { from: day, to: first } : { from: first, to: day });
  };

  return (
    <div className="ds-range" role="group" aria-label="Khoảng thời gian">
      <button type="button" aria-label="Kỳ trước" title="Kỳ trước" disabled={!previous} onClick={() => previous && onChange(previous)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <Popover.Root
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          setFirst(null);
          setMonth(value.to.slice(0, 7));
        }}
      >
        <Popover.Trigger asChild>
          <button type="button">
            <CalendarDays aria-hidden="true" />
            <span className="ds-num">{name ? <><b>{name}</b> · </> : null}{dates}</span>
            <ChevronDown aria-hidden="true" />
          </button>
        </Popover.Trigger>
        <Popover.Portal container={container ?? undefined}>
          <Popover.Content align="end" sideOffset={6} collisionPadding={12} className="ds ds-rangepop" aria-label="Chọn khoảng thời gian">
            <div className="ds-rangepop__quick">
              {rangePresets(today).map((item) => (
                <button key={item.label} type="button" aria-pressed={!first && item.label === name} onClick={() => apply(item.range)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="ds-rangepop__month">
              <div className="ds-rangepop__head">
                <button type="button" aria-label="Tháng trước đó" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft aria-hidden="true" /></button>
                <strong aria-live="polite">Tháng {Number(month.slice(5))}, {month.slice(0, 4)}</strong>
                <button type="button" aria-label="Tháng kế tiếp" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight aria-hidden="true" /></button>
              </div>
              <div className="ds-rangepop__days" onKeyDown={moveFocus}>
                {WEEKDAYS.map((day) => <span key={day} aria-hidden="true">{day}</span>)}
                {Array.from({ length: blanks }, (_, index) => <span key={index} aria-hidden="true" />)}
                {days.map((day) => {
                  const end = day === shown.from || day === shown.to;
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-label={formatVietnamDate(day)}
                      aria-pressed={end}
                      aria-current={day === today ? "date" : undefined}
                      disabled={day > today || (first !== null && (day > shiftDay(first, MAX_DAYS - 1) || day < shiftDay(first, 1 - MAX_DAYS)))}
                      className={end ? "is-end" : day > shown.from && day < shown.to ? "is-in" : undefined}
                      onClick={() => pick(day)}
                    >
                      {Number(day.slice(8))}
                    </button>
                  );
                })}
              </div>
              <p aria-live="polite">{first ? `Từ ${formatVietnamDate(first)}, bấm tiếp ngày cuối` : "Bấm ngày đầu rồi ngày cuối"}</p>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <button type="button" aria-label="Kỳ sau" title="Kỳ sau" disabled={!next} onClick={() => next && onChange(next)}>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}
