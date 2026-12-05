import { getVietnamNowParts, parseDateOnly } from "./time.js";

// Khoảng người khám được đặt trực tuyến (giờ Việt Nam): giờ bắt đầu phải sau "bây giờ + thời gian đặt trước tối thiểu" và
// ngày khám nằm trong số ngày đang mở, tính cả hôm nay. Nhân viên thao tác trên trang quản trị không bị khoảng này giới hạn.
export type BookingWindow = {
  openDays: number;
  minLeadMinutes: number;
  today: Date;
  lastDate: Date;
  earliestDate: Date;
  /** HH:mm: trong ngày `earliestDate` chỉ nhận giờ bắt đầu sau mốc này. */
  earliestTime: string;
};

const DAY_MS = 86_400_000;

export const computeBookingWindow = (openDays: number, minLeadMinutes: number, now = new Date()): BookingWindow => {
  const today = parseDateOnly(getVietnamNowParts(now).date);
  const earliest = getVietnamNowParts(new Date(now.getTime() + minLeadMinutes * 60_000));
  return {
    openDays,
    minLeadMinutes,
    today,
    lastDate: new Date(today.getTime() + (openDays - 1) * DAY_MS),
    earliestDate: parseDateOnly(earliest.date),
    earliestTime: earliest.time,
  };
};

export const isTooSoon = (window: BookingWindow, date: Date, startTime: string) =>
  date.getTime() < window.earliestDate.getTime() ||
  (date.getTime() === window.earliestDate.getTime() && startTime <= window.earliestTime);

export const isNotOpenYet = (window: BookingWindow, date: Date) => date.getTime() > window.lastDate.getTime();

export const isOpenForBooking = (window: BookingWindow, date: Date, startTime: string) =>
  !isNotOpenYet(window, date) && !isTooSoon(window, date, startTime);
