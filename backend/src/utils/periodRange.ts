// Khoảng ngày dạng YYYY-MM-DD, gồm cả hai đầu.
export type DayRange = { from: string; to: string };

const parse = (day: string) => new Date(`${day}T00:00:00.000Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);

export const addDays = (day: string, amount: number) => {
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return format(date);
};

/**
 * Kỳ để so sánh. Kỳ bắt đầu từ mùng 1 và nằm gọn trong một tháng thì so với cùng các ngày của tháng trước
 * (tháng trước ngắn hơn thì dừng ở ngày cuối; kỳ là cả tháng thì so với cả tháng trước); còn lại lùi đúng số ngày của kỳ.
 */
export const monthlyOrPreviousRange = ({ from, to }: DayRange): DayRange => {
  const start = parse(from);
  if (from.endsWith("-01") && from.slice(0, 7) === to.slice(0, 7)) {
    const lastBefore = addDays(from, -1);
    const wholeMonth = addDays(to, 1).endsWith("-01");
    const sameDay = `${lastBefore.slice(0, 7)}-${to.slice(8)}`;
    return { from: `${lastBefore.slice(0, 7)}-01`, to: wholeMonth || sameDay > lastBefore ? lastBefore : sameDay };
  }
  const length = Math.round((parse(to).getTime() - start.getTime()) / 86_400_000) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
};
