import assert from "node:assert/strict";
import test from "node:test";
import { positivePage } from "../catalog-navigation";

test("số trang chỉ nhận số nguyên dương an toàn, không nhận vô hạn hay phần thập phân", () => {
  for (const value of [null, undefined, "", "-1", "0", "1.5", "Infinity", "abc", "9007199254740992"]) assert.equal(positivePage(value), 1);
  assert.equal(positivePage("2"), 2);
});
