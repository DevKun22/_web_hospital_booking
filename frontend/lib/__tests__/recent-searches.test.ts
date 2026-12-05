import assert from "node:assert/strict";
import { test } from "node:test";

import { addRecent } from "../../features/search/recent-searches";

test("tìm gần đây: mới nhất đứng đầu, không trùng hoa thường, tối đa năm mục, bỏ từ quá ngắn", () => {
  assert.deepEqual(addRecent([], " khoa nhi "), ["khoa nhi"]);
  assert.deepEqual(addRecent(["tim", "Khoa Nhi"], "khoa nhi"), ["khoa nhi", "tim"]);
  assert.equal(addRecent(["a1", "a2", "a3", "a4", "a5"], "a6").length, 5);
  assert.deepEqual(addRecent(["tim"], "a"), ["tim"]);
});
