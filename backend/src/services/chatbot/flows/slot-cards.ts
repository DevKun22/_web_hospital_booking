import type { ChatBookingDraft } from "../chatbot.types.js";

// Quy tắc chọn thẻ giờ khám trong khung chat: mỗi bác sĩ một thẻ ở ngày sớm nhất còn giờ; đã chọn bác sĩ thì mỗi ngày một thẻ.
// Dùng chung cho lúc nạp đủ giờ từ DB và lúc dựng thẻ, để số "còn thêm" luôn là số thật.

const DOCTOR_CARDS = 3;
const DAY_CARDS = 2;
/** Số giờ hiện sẵn trên mỗi thẻ; phần còn lại nằm sau nút "Xem thêm". */
export const SLOT_PREVIEW = 3;

type SlotLike = { id: string; doctorId: string; date: string; startTime: string };

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const slotCardsOf = <T extends SlotLike>(slots: T[], draft: Pick<ChatBookingDraft, "doctorId" | "preferredTime">): T[][] => {
  const cards = new Map<string, T[]>();
  const doctors = new Set<string>();
  const limit = draft.doctorId ? DAY_CARDS : DOCTOR_CARDS;
  for (const slot of slots) {
    const key = `${slot.doctorId}|${slot.date}`;
    const card = cards.get(key);
    if (card) {
      if (!card.some((item) => item.id === slot.id)) card.push(slot);
    } else if (cards.size < limit && (draft.doctorId || !doctors.has(slot.doctorId))) {
      cards.set(key, [slot]);
      doctors.add(slot.doctorId);
    }
  }
  const byTime = (a: T, b: T) => a.startTime.localeCompare(b.startTime);
  return [...cards.values()].map((card) => {
    if (!draft.preferredTime) return card.sort(byTime);
    // Hỏi một giờ cụ thể: các giờ gần nhất đứng trước để nằm trong phần hiện sẵn.
    const wanted = minutesOf(draft.preferredTime);
    const near = [...card].sort((a, b) => Math.abs(minutesOf(a.startTime) - wanted) - Math.abs(minutesOf(b.startTime) - wanted) || byTime(a, b));
    return [...near.slice(0, SLOT_PREVIEW).sort(byTime), ...near.slice(SLOT_PREVIEW).sort(byTime)];
  });
};
