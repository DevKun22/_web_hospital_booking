import assert from "node:assert/strict";
import test from "node:test";
import { changePercent, completionRate, departmentRows, formatRate, formatShortMoney, lastDays, monthDays, noShowRate, rangeName, rangePresets, shiftMonth, stepRange, thisMonth, trendOf, unusualDays } from "../operations-overview";

test("kỳ chọn nhanh dừng ở hôm qua, riêng mùng 1 thì lấy hôm nay", () => {
  assert.deepEqual(thisMonth("2026-12-29"), { from: "2026-12-01", to: "2026-12-28" });
  assert.deepEqual(thisMonth("2027-01-01"), { from: "2027-01-01", to: "2027-01-01" });
  assert.deepEqual(lastDays("2027-01-03", 7), { from: "2026-12-27", to: "2027-01-02" });
});

test("lùi, tiến kỳ: theo tháng thì đi theo tháng, còn lại đi đúng số ngày, không vượt quá hôm nay", () => {
  const today = "2026-12-29";
  const november = { from: "2026-11-01", to: "2026-11-30" };
  assert.deepEqual(stepRange(thisMonth(today), -1, today), november);
  assert.deepEqual(stepRange(november, 1, today), thisMonth(today));
  assert.deepEqual(stepRange({ from: "2026-03-01", to: "2026-03-31" }, -1, today), { from: "2026-02-01", to: "2026-02-28" });
  assert.equal(stepRange(thisMonth(today), 1, today), null);
  assert.deepEqual(stepRange({ from: today, to: today }, -1, today), { from: "2026-12-28", to: "2026-12-28" });
  assert.deepEqual(stepRange({ from: "2026-12-28", to: "2026-12-28" }, 1, today), { from: today, to: today });
  assert.deepEqual(stepRange(lastDays(today, 7), -1, today), { from: "2026-12-15", to: "2026-12-21" });
  assert.equal(stepRange(lastDays(today, 7), 1, today), null);
});

test("tên kỳ và lịch tháng", () => {
  const today = "2026-12-29";
  for (const { label, range } of rangePresets(today)) assert.equal(rangeName(range, today), label);
  assert.equal(rangeName({ from: "2026-10-01", to: "2026-10-31" }, today), "Tháng 10");
  assert.equal(rangeName({ from: "2026-12-10", to: "2026-12-15" }, today), null);
  assert.equal(monthDays("2026-12").blanks, 1);
  assert.equal(monthDays("2028-02").days.length, 29);
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
});

test("tỷ lệ chỉ chia cho lịch đã có kết quả; chưa có lịch thì không ra số", () => {
  const month = { completed: 1422, cancelled: 160, noShow: 107 };
  assert.equal(formatRate(completionRate(month)), "84,2%");
  assert.equal(formatRate(noShowRate(month)), "7,0%");
  assert.equal(formatRate(completionRate({ completed: 0, cancelled: 0, noShow: 0 })), "–");
  assert.equal(changePercent(5, 0), null);
  assert.equal(formatShortMoney(448_741_900), "448,7 triệu");
  assert.equal(formatShortMoney(561_000), "561.000 ₫");
});

test("khoa hủy, vắng cao hơn mức chung từ 3 điểm thì được đánh dấu", () => {
  const rows = departmentRows([
    { id: "a", name: "A", completed: 90, missed: 10 },
    { id: "b", name: "B", completed: 45, missed: 15 },
  ]);
  assert.deepEqual(rows.map((row) => [row.id, row.high, Math.round(row.width)]), [["a", false, 100], ["b", true, 50]]);
});

test("mức thay đổi: vắng tăng là xấu đi, đổi ít thì gần như cũ, kỳ trước trống thì không so", () => {
  const of = (...input: Parameters<typeof trendOf>) => { const trend = trendOf(...input); return trend && [trend.delta, trend.label]; };
  assert.deepEqual(of(2.03, 1, false), [2, "Xấu đi"]);
  assert.deepEqual(of(-2.03, 1, false), [-2, "Tốt lên"]);
  assert.deepEqual(of(-8.2, 5), [-8.2, "Xấu đi"]);
  assert.deepEqual(of(5, 5), [5, "Tốt lên"]);
  assert.deepEqual(of(-3.96, 5), [-4, "Gần như cũ"]);
  assert.deepEqual(of(0.01, 1), [0, "Gần như cũ"]);
  assert.equal(trendOf(null, 5), null);
});

test("ngày bất thường: từ 10 lịch và quá nửa hủy, vắng; tỷ lệ vắng tính lại khi bỏ ngày đó", () => {
  const day = (date: string, completed: number, cancelled: number, noShow: number) => ({ date, completed, cancelled, noShow, collected: 0 });
  const month = [day("2026-12-26", 2, 1, 2), day("2026-12-27", 1420, 148, 77), day("2026-12-28", 0, 11, 28)];
  const { days, noShowWithout } = unusualDays(month);
  assert.deepEqual(days.map((item) => item.date), ["2026-12-28"]);
  assert.equal(formatRate(noShowWithout), "5,3%");
  assert.deepEqual(unusualDays([day("2026-12-01", 5, 5, 0)]).days, []);
  assert.equal(unusualDays([day("2026-12-28", 0, 11, 28)]).noShowWithout, null);
});
