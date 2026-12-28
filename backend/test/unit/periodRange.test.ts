import assert from "node:assert/strict";
import test from "node:test";
import { monthlyOrPreviousRange } from "../../src/utils/periodRange.js";

test("kỳ so sánh: trong tháng thì cùng các ngày của tháng trước, còn lại lùi đúng số ngày", () => {
  const previous = (from: string, to: string) => Object.values(monthlyOrPreviousRange({ from, to })).join(" ");
  assert.equal(previous("2026-12-01", "2026-12-28"), "2026-11-01 2026-11-28");
  assert.equal(previous("2027-01-01", "2027-01-05"), "2026-12-01 2026-12-05");
  // Cả tháng so với cả tháng; tháng trước ngắn hơn thì dừng ở ngày cuối.
  assert.equal(previous("2027-02-01", "2027-02-28"), "2027-01-01 2027-01-31");
  assert.equal(previous("2027-03-01", "2027-03-30"), "2027-02-01 2027-02-28");
  assert.equal(previous("2026-12-22", "2026-12-28"), "2026-12-15 2026-12-21");
  assert.equal(previous("2026-11-01", "2026-12-15"), "2026-09-17 2026-10-31");
});
