import type { OperationsOverviewData } from "./types";

// Cách tính các chỉ số trang Tổng quan. Mẫu số chỉ gồm lịch đã có kết quả, nên lịch chưa tới lượt không kéo tỷ lệ xuống.
export type DayRange = { from: string; to: string };

export const shiftDay = (day: string, amount: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};

/** "Tháng này", "7 ngày qua" dừng ở hôm qua vì hôm nay chưa trọn ngày; riêng mùng 1 thì "Tháng này" chỉ có hôm nay. */
export const lastDays = (today: string, days: number): DayRange => ({ from: shiftDay(today, -days), to: shiftDay(today, -1) });
export const thisMonth = (today: string): DayRange => {
  const first = `${today.slice(0, 7)}-01`;
  return { from: first, to: today === first ? today : shiftDay(today, -1) };
};
const firstOfMonth = (day: string, months = 0) => {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
};
/** Trọn tháng, `months` tháng trước hoặc sau tháng của `day`. */
const wholeMonth = (day: string, months: number): DayRange => ({ from: firstOfMonth(day, months), to: shiftDay(firstOfMonth(day, months + 1), -1) });

export const rangePresets = (today: string): { label: string; range: DayRange }[] => [
  { label: "Hôm nay", range: { from: today, to: today } },
  { label: "Hôm qua", range: lastDays(today, 1) },
  { label: "7 ngày qua", range: lastDays(today, 7) },
  { label: "30 ngày qua", range: lastDays(today, 30) },
  { label: "Tháng này", range: thisMonth(today) },
  { label: "Tháng trước", range: wholeMonth(today, -1) },
];

const sameRange = (left: DayRange, right: DayRange) => left.from === right.from && left.to === right.to;
/** Tên của kỳ đang xem ("Tháng này", "Tháng 10"); khoảng tự chọn thì không có tên. */
export const rangeName = (range: DayRange, today: string) =>
  rangePresets(today).find((item) => sameRange(item.range, range))?.label ?? (sameRange(range, wholeMonth(range.from, 0)) ? `Tháng ${Number(range.from.slice(5, 7))}` : null);

/** Lùi hoặc tiến một kỳ: đang xem theo tháng thì đi theo tháng, còn lại đi đúng số ngày của kỳ. Null khi kỳ sau chưa tới. */
export const stepRange = (range: DayRange, direction: -1 | 1, today: string): DayRange | null => {
  const current = thisMonth(today);
  let next: DayRange;
  if (range.from !== range.to && (sameRange(range, current) || sameRange(range, wholeMonth(range.from, 0)))) {
    next = wholeMonth(range.from, direction);
    if (next.from === current.from) next = current;
  } else {
    const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;
    next = { from: shiftDay(range.from, days * direction), to: shiftDay(range.to, days * direction) };
  }
  return next.to > today ? null : next;
};

/** Các ngày của một tháng, kèm số ô trống trước mùng 1 (tuần bắt đầu từ thứ Hai). */
export const monthDays = (month: string) => {
  const { from, to } = wholeMonth(`${month}-01`, 0);
  return {
    blanks: (new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7,
    days: Array.from({ length: Number(to.slice(8)) }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`),
  };
};
export const shiftMonth = (month: string, amount: number) => firstOfMonth(`${month}-01`, amount).slice(0, 7);

const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

type Outcome = { completed: number; cancelled: number; noShow: number };
/** Khám xong ÷ (khám xong + hủy + vắng). */
export const completionRate = (value: Outcome) => share(value.completed, value.completed + value.cancelled + value.noShow);
/** Vắng ÷ (khám xong + vắng): lịch đã hủy trước thì không ai phải chờ. */
export const noShowRate = (value: Outcome) => share(value.noShow, value.completed + value.noShow);
export const slotRate = ({ slotsBooked, slotsOpen }: OperationsOverviewData["current"]) => share(slotsBooked, slotsBooked + slotsOpen);

/** Thay đổi so với kỳ trước, tính bằng phần trăm; kỳ trước bằng 0 thì không so được. */
export const changePercent = (current: number, previous: number) => (previous > 0 ? ((current - previous) / previous) * 100 : null);

export type Trend = { delta: number; label: "Tốt lên" | "Xấu đi" | "Gần như cũ"; tone: "good" | "bad" | "flat" };
/** Đổi ít hơn mức này thì coi như không đổi: 5% với số tiền, số lượt; 1 điểm với tỷ lệ. */
export const FLAT_PERCENT = 5;
export const FLAT_POINTS = 1;
/** Hướng nói bằng dấu của `delta`, tốt hay xấu nói bằng chữ và màu: vắng mặt tăng là xấu đi. */
export const trendOf = (value: number | null, flatBelow: number, upIsGood = true): Trend | null => {
  if (value === null) return null;
  const delta = Math.round(value * 10) / 10;
  if (Math.abs(delta) < flatBelow) return { delta, label: "Gần như cũ", tone: "flat" };
  return delta > 0 === upIsGood ? { delta, label: "Tốt lên", tone: "good" } : { delta, label: "Xấu đi", tone: "bad" };
};

/** Ngày có từ 10 lịch trở lên mà quá nửa bị hủy hoặc vắng: một ngày như vậy đủ kéo lệch cả kỳ. */
const UNUSUAL_MIN_VISITS = 10;
export const unusualDays = (daily: OperationsOverviewData["daily"]) => {
  const missed = (day: Outcome) => day.cancelled + day.noShow;
  const isUnusual = (day: Outcome) => day.completed + missed(day) >= UNUSUAL_MIN_VISITS && missed(day) > day.completed;
  const days = daily.filter(isUnusual);
  const rest = daily.filter((day) => !isUnusual(day));
  const total = (key: keyof Outcome) => rest.reduce((sum, day) => sum + day[key], 0);
  return { days, noShowWithout: noShowRate({ completed: total("completed"), cancelled: total("cancelled"), noShow: total("noShow") }) };
};

/** Khoa có tỷ lệ hủy, vắng cao hơn mức chung từ 3 điểm phần trăm trở lên thì cần chú ý. */
const ATTENTION_POINTS = 3;
export const departmentRows = (departments: OperationsOverviewData["departments"]) => {
  const missed = departments.reduce((total, item) => total + item.missed, 0);
  const all = departments.reduce((total, item) => total + item.completed + item.missed, 0);
  const average = share(missed, all) ?? 0;
  const longest = Math.max(1, ...departments.map((item) => item.completed));
  return departments.map((item) => {
    const rate = share(item.missed, item.completed + item.missed) ?? 0;
    return { ...item, rate, width: (item.completed / longest) * 100, high: departments.length > 1 && rate >= average + ATTENTION_POINTS };
  });
};

const decimal = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const formatRate = (value: number | null) => (value === null ? "–" : `${decimal.format(value)}%`);
export const formatDecimal = (value: number) => decimal.format(value);
/** Số tiền gọn để đọc lướt: 448,7 triệu; dưới một triệu thì ghi đủ. */
export const formatShortMoney = (value: number) => {
  if (Math.abs(value) >= 1_000_000_000) return `${decimal.format(value / 1_000_000_000)} tỷ`;
  if (Math.abs(value) >= 1_000_000) return `${decimal.format(value / 1_000_000)} triệu`;
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(value))} ₫`;
};
