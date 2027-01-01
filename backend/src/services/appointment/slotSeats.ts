import { Prisma } from "../../../generated/prisma/client.js";
import { AppError } from "../../utils/appError.js";

// Một khung giờ nhận `capacity` người. Trạng thái AVAILABLE nghĩa là còn chỗ, BOOKED nghĩa là đã đủ chỗ.
// Mọi nơi giữ chỗ và trả chỗ đều đi qua đây để số đã đặt, trạng thái và số thứ tự không lệch nhau.

/** Mỗi người trong khung cần ít nhất chừng này phút. */
const MIN_MINUTES_PER_SEAT = 5;

export const assertSeatMinutes = (slotDuration: number, slotCapacity: number) => {
  if (slotDuration / slotCapacity >= MIN_MINUTES_PER_SEAT) return;
  const most = Math.floor(slotDuration / MIN_MINUTES_PER_SEAT);
  throw new AppError(`Khung ${slotDuration} phút nhận tối đa ${most} người, để mỗi người có ít nhất ${MIN_MINUTES_PER_SEAT} phút.`, 400, "SLOT_CAPACITY_TOO_HIGH");
};

type SlotHours = { startTime: string; endTime: string; capacity: number };
export type Seat = { queueNumber: number | null; startTime: string; endTime: string };

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * Giờ dự kiến của số thứ tự `number`: khung giờ chia đều cho số chỗ, người cuối nhận phần phút lẻ.
 * Khung một chỗ thì giờ khám là cả khung và không có số thứ tự.
 */
export const seatOf = (slot: SlotHours, number: number): Seat => {
  if (slot.capacity <= 1) return { queueNumber: null, startTime: slot.startTime, endTime: slot.endTime };
  const start = toMinutes(slot.startTime);
  const each = Math.floor((toMinutes(slot.endTime) - start) / slot.capacity);
  return {
    queueNumber: number,
    startTime: toTime(start + (number - 1) * each),
    endTime: number >= slot.capacity ? slot.endTime : toTime(start + number * each),
  };
};

/** Chỗ sẽ nhận nếu đặt ngay bây giờ: số nhỏ nhất còn trống, nên chỗ vừa hủy được dùng lại đúng giờ cũ. */
export const nextSeatOf = (slot: SlotHours, taken: (number | null)[]): Seat => {
  const used = new Set(taken);
  let number = 1;
  while (used.has(number) && number < slot.capacity) number += 1;
  return seatOf(slot, number);
};

/** Giữ một chỗ. Trả null khi khung đã đủ, bị khóa hoặc không thuộc bác sĩ: điều kiện xét ngay trong câu lệnh ghi. */
export const claimSeat = async (tx: Prisma.TransactionClient, slotId: string, doctorId: string): Promise<Seat | null> => {
  const [slot] = await tx.$queryRaw<SlotHours[]>(Prisma.sql`
    UPDATE "DoctorTimeSlot"
    SET "bookedCount" = "bookedCount" + 1,
        "status" = CASE WHEN "bookedCount" + 1 >= "capacity" THEN 'BOOKED'::"TimeSlotStatus" ELSE "status" END,
        "updatedAt" = now() AT TIME ZONE 'UTC'
    WHERE "id" = ${slotId} AND "doctorId" = ${doctorId} AND "status" = 'AVAILABLE' AND "bookedCount" < "capacity"
    RETURNING "startTime", "endTime", "capacity"
  `);
  if (!slot) return null;
  // Câu lệnh trên đã khóa dòng khung giờ đến hết giao dịch nên không ai chen vào lấy cùng số.
  const taken = await tx.appointment.findMany({ where: { timeSlotId: slotId }, select: { queueNumber: true } });
  return nextSeatOf(slot, taken.map((item) => item.queueNumber));
};

/** Trả một chỗ. Khung đã đủ thì mở lại; khung đang bị khóa vẫn khóa. */
export const releaseSeat = (tx: Prisma.TransactionClient, slotId: string) =>
  tx.$executeRaw(Prisma.sql`
    UPDATE "DoctorTimeSlot"
    SET "bookedCount" = GREATEST("bookedCount" - 1, 0),
        "status" = CASE WHEN "status" = 'BOOKED' THEN 'AVAILABLE'::"TimeSlotStatus" ELSE "status" END,
        "updatedAt" = now() AT TIME ZONE 'UTC'
    WHERE "id" = ${slotId}
  `);
