import assert from "node:assert/strict";
import test from "node:test";
import { withRecentSearch } from "../../features/search/recent-searches";

test("từ khóa vừa tìm: mới nhất đứng đầu, không lặp, tối đa năm, bỏ từ quá ngắn", () => {
  assert.deepEqual(withRecentSearch(["Da liễu", "Tim mạch"], " tim mạch "), ["tim mạch", "Da liễu"]);
  assert.equal(withRecentSearch(["a1", "a2", "a3", "a4", "a5"], "mới").length, 5);
  assert.deepEqual(withRecentSearch(["Da liễu"], "x"), ["Da liễu"]);
});
