import type { PublicSlot } from "@/lib/public-slots-query";

// Khung giờ nhận nhiều người: cách viết giờ khung, số chỗ còn lại và số thứ tự, dùng chung cho mọi nơi chọn giờ và xem lịch.

type Slot = Pick<PublicSlot, "startTime" | "endTime" | "capacity" | "remaining" | "nextSeat">;

const hour = (time: string) => time.slice(0, 5);

export const isSharedSlot = (slot: Pick<Slot, "capacity">) => (slot.capacity ?? 1) > 1;

export const slotHours = (slot: Pick<Slot, "startTime" | "endTime">) => `${hour(slot.startTime)}–${hour(slot.endTime)}`;

/** Dòng nhỏ dưới giờ trong ô chọn. */
export const seatsLeftText = (slot: Slot) => (isSharedSlot(slot) ? `Còn ${slot.remaining ?? slot.capacity} chỗ` : "1 người");

const minuteOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** "Mỗi khung 30 phút"; rỗng khi các khung dài ngắn khác nhau. */
export const slotLengthText = (slots: Pick<Slot, "startTime" | "endTime">[]) => {
  const lengths = new Set(slots.map((slot) => minuteOf(slot.endTime) - minuteOf(slot.startTime)));
  return lengths.size === 1 ? `Mỗi khung ${[...lengths][0]} phút` : "";
};

/** Số thứ tự sẽ nhận nếu đặt ngay; rỗng với khung một người. */
export const nextSeatText = (slot: Slot) => (slot.nextSeat ? `số ${slot.nextSeat.queueNumber}, khám khoảng ${hour(slot.nextSeat.startTime)}` : "");

/** Câu nói rõ chỗ sẽ nhận, hiện khi đã chọn giờ. */
export const seatLine = (slot: Slot) => (slot.nextSeat ? `Bạn nhận ${nextSeatText(slot)}` : "Khung riêng cho một người");

/** Dòng dưới giờ khám của lịch đã đặt; rỗng khi lịch không có số thứ tự. */
export const queueText = (visit: { queueNumber?: number | null; startTime: string }) =>
  visit.queueNumber ? `Số thứ tự ${visit.queueNumber} · dự kiến khám lúc ${hour(visit.startTime)}` : "";
