import type { OperationsOverviewData } from "./types";

// Cách tính các chỉ số trang Tổng quan. Mẫu số chỉ gồm lịch đã có kết quả, nên lịch chưa tới lượt không kéo tỷ lệ xuống.
export type DayRange = { from: string; to: string };

const shift = (day: string, amount: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};

/** Các kỳ chọn nhanh dừng ở hôm qua vì hôm nay chưa trọn ngày; riêng mùng 1 thì "Tháng này" chỉ có hôm nay. */
export const lastDays = (today: string, days: number): DayRange => ({ from: shift(today, -days), to: shift(today, -1) });
export const thisMonth = (today: string): DayRange => {
  const first = `${today.slice(0, 7)}-01`;
  return { from: first, to: today === first ? today : shift(today, -1) };
};

const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

type Outcome = { completed: number; cancelled: number; noShow: number };
/** Khám xong ÷ (khám xong + hủy + vắng). */
export const completionRate = (value: Outcome) => share(value.completed, value.completed + value.cancelled + value.noShow);
/** Vắng ÷ (khám xong + vắng): lịch đã hủy trước thì không ai phải chờ. */
export const noShowRate = (value: Outcome) => share(value.noShow, value.completed + value.noShow);
export const slotRate = ({ slotsBooked, slotsOpen }: OperationsOverviewData["current"]) => share(slotsBooked, slotsBooked + slotsOpen);

/** Thay đổi so với kỳ trước, tính bằng phần trăm; kỳ trước bằng 0 thì không so được. */
export const changePercent = (current: number, previous: number) => (previous > 0 ? ((current - previous) / previous) * 100 : null);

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
  return `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
};
