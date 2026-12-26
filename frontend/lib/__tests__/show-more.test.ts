import assert from "node:assert/strict";
import test from "node:test";
import { matchesSearch, showMoreLabel, shownLabel, visibleCount } from "../show-more";

test("hiện từng đợt, không vượt tổng và không ẩn mục đang chọn", () => {
  assert.equal(visibleCount(42, 8, 0, -1), 8);
  assert.equal(visibleCount(42, 8, 16, -1), 16);
  assert.equal(visibleCount(5, 8, 0, -1), 5);
  assert.equal(visibleCount(42, 8, 0, 10), 16);
});

test("câu chữ nói rõ còn bao nhiêu", () => {
  assert.equal(shownLabel(8, 42, "bác sĩ"), "Đang hiện 8 trong 42 bác sĩ");
  assert.equal(shownLabel(5, 5, "gói khám"), "5 gói khám");
  assert.equal(showMoreLabel(34, 8, "bác sĩ"), "Xem thêm 8 trong 34 còn lại");
  assert.equal(showMoreLabel(6, 8, "bác sĩ"), "Xem thêm 6 bác sĩ");
});

test("tìm không cần dấu, đủ mọi từ", () => {
  assert.equal(matchesSearch("Nguyễn Đức Minh Khoa nhi", "duc nhi"), true);
  assert.equal(matchesSearch("Nguyễn Đức Minh Khoa nhi", "duc tim"), false);
  assert.equal(matchesSearch("Bất kỳ", ""), true);
});
