import { Prisma } from "../../generated/prisma/client.js";
import type { BookingWindow } from "../utils/bookingWindow.js";

const FEATURED_AVAILABILITY_DAYS = 14;

// Cửa sổ "còn giờ trống": từ mốc đặt sớm nhất và trong availabilityDays, không vượt quá ngày đang mở đặt.
// Một nguồn duy nhất cho cả bộ lọc Prisma lẫn truy vấn SQL thô.
export const getFeaturedAvailabilityWindow = (window: BookingWindow, availabilityDays = FEATURED_AVAILABILITY_DAYS) => {
  const days = Math.min(availabilityDays, window.openDays);
  const endExclusive = new Date(window.today.getTime() + days * 86_400_000);
  const afterEarliest = new Date(window.earliestDate.getTime() + 86_400_000);
  return { earliestDate: window.earliestDate, earliestTime: window.earliestTime, afterEarliest, endExclusive };
};

export const buildFeaturedSlotWhere = (
  window: BookingWindow,
  availabilityDays = FEATURED_AVAILABILITY_DAYS,
): Prisma.DoctorTimeSlotWhereInput => {
  const { earliestDate, earliestTime, afterEarliest, endExclusive } = getFeaturedAvailabilityWindow(window, availabilityDays);

  return {
    status: "AVAILABLE",
    OR: [
      {
        date: { equals: earliestDate, lt: endExclusive },
        startTime: { gt: earliestTime },
      },
      {
        date: {
          gte: afterEarliest,
          lt: endExclusive,
        },
      },
    ],
  };
};

export const publicBookableDoctorWhere = (
  slotWhere: Prisma.DoctorTimeSlotWhereInput,
): Prisma.DoctorProfileWhereInput => ({
  isAvailable: true,
  user: { isActive: true },
  timeSlots: { some: slotWhere },
});

export const publicCompletePackageWhere: Prisma.PackageWhereInput = {
  items: { some: { included: true } },
  OR: [
    { departmentId: null },
    { department: { is: { isActive: true } } },
  ],
};
