import type { PublicSlot } from "@/lib/public-slots-query";

// Khung giờ nhận nhiều người: cách viết giờ khung, số chỗ còn lại và số thứ tự, dùng chung cho mọi nơi chọn giờ và xem lịch.

type Slot = Pick<PublicSlot, "startTime" | "endTime" | "capacity" | "remaining" | "nextSeat">;

const hour = (time: string) => time.slice(0, 5);

export const isSharedSlot = (slot: Pick<Slot, "capacity">) => (slot.capacity ?? 1) > 1;

/** "08:30" với khung một người, "08:00–09:00" với khung nhiều người. */
export const slotHours = (slot: Slot) => (isSharedSlot(slot) ? `${hour(slot.startTime)}–${hour(slot.endTime)}` : hour(slot.startTime));

export const seatsLeftText = (slot: Slot) => `Còn ${slot.remaining ?? slot.capacity}/${slot.capacity} chỗ`;

/** Số thứ tự sẽ nhận nếu đặt ngay; rỗng với khung một người. */
export const nextSeatText = (slot: Slot) => (slot.nextSeat ? `số ${slot.nextSeat.queueNumber}, khám khoảng ${hour(slot.nextSeat.startTime)}` : "");

/** Dòng dưới giờ khám của lịch đã đặt; rỗng khi lịch không có số thứ tự. */
export const queueText = (visit: { queueNumber?: number | null; startTime: string }) =>
  visit.queueNumber ? `Số thứ tự ${visit.queueNumber} · dự kiến khám lúc ${hour(visit.startTime)}` : "";
