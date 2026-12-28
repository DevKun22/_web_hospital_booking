import assert from "node:assert/strict";
import test from "node:test";
import { changePercent, completionRate, departmentRows, formatRate, formatShortMoney, lastDays, noShowRate, thisMonth } from "../operations-overview";

test("kỳ chọn nhanh dừng ở hôm qua, riêng mùng 1 thì lấy hôm nay", () => {
  assert.deepEqual(thisMonth("2026-12-29"), { from: "2026-12-01", to: "2026-12-28" });
  assert.deepEqual(thisMonth("2027-01-01"), { from: "2027-01-01", to: "2027-01-01" });
  assert.deepEqual(lastDays("2027-01-03", 7), { from: "2026-12-27", to: "2027-01-02" });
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
