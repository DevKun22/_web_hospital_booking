import { AppError } from "../utils/appError.js";
import { computeBookingWindow, isNotOpenYet, isTooSoon } from "../utils/bookingWindow.js";
import { isSlotStartInPastVietnamTime, toDateOnly } from "../utils/time.js";
import PolicyService from "./policy.service.js";

const BookingWindowService = {
  async current(now = new Date()) {
    const { bookingOpenDays, bookingMinLeadMinutes } = await PolicyService.get();
    return computeBookingWindow(bookingOpenDays, bookingMinLeadMinutes, now);
  },

  /** Cho giao diện: mở đặt đến ngày nào và phải đặt trước bao lâu. */
  async describe() {
    const window = await this.current();
    return { openDays: window.openDays, minLeadMinutes: window.minLeadMinutes, lastDate: toDateOnly(window.lastDate) };
  },

  /** Chặn người khám đặt hoặc đổi sang giờ đã qua, quá sát giờ khám hoặc ngày chưa mở. */
  async assertOpen(slot: { date: Date; startTime: string }) {
    if (isSlotStartInPastVietnamTime(slot.date, slot.startTime)) {
      throw new AppError("Khung giờ khám đã qua", 400);
    }
    const window = await this.current();
    if (isNotOpenYet(window, slot.date)) {
      throw new AppError("Ngày này chưa mở đặt lịch. Vui lòng chọn ngày gần hơn.", 409, "BOOKING_NOT_OPEN");
    }
    if (isTooSoon(window, slot.date, slot.startTime)) {
      throw new AppError(
        `Cần đặt trước giờ khám ít nhất ${window.minLeadMinutes} phút. Vui lòng chọn giờ khác.`,
        409,
        "BOOKING_TOO_SOON",
      );
    }
  },
};

export default BookingWindowService;
