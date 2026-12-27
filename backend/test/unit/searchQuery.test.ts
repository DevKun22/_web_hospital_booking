import assert from "node:assert/strict";
import test from "node:test";

import { parseSearchText } from "../../src/services/search/search.query.js";

test("accents are folded, words are AND-ed and only the last word is a prefix term", () => {
  const parsed = parseSearchText("  Tim  Mạch Đau Ngực ");
  assert.deepEqual(parsed.tokens, ["tim", "mach", "dau", "nguc"]);
  assert.equal(parsed.phrase, "tim mach dau nguc");
  assert.equal(parsed.tsQuery, "tim & mach & dau & nguc:*");
  assert.equal(parseSearchText("tim").tsQuery, "tim:*");
});

test("tsquery operators and punctuation can never reach the query text", () => {
  const parsed = parseSearchText("tim' | !mach & (x):* -- \"y\" % _ \\");
  assert.match(parsed.tsQuery, /^[a-z0-9:* &]+$/);
  assert.equal(parsed.tsQuery, "tim & mach & x & y:*");
  assert.match(parsed.phrase, /^[a-z0-9 ]+$/);
  assert.deepEqual(parsed.tokens, ["tim", "mach", "x", "y"]);
});

test("the number of terms is capped and empty input yields no terms", () => {
  assert.equal(parseSearchText("a b c d e f g h i j k l m").tokens.length, 10);
  assert.deepEqual(parseSearchText("   ... !!! ").tokens, []);
  assert.equal(parseSearchText("").tsQuery, "");
});

test("giới tính bác sĩ, từ đang gõ dở và các từ để tìm mục gần nhất", () => {
  for (const [text, gender, tokens] of [["bác sĩ nữ", "FEMALE", []], ["bác sĩ da liễu nữ", "FEMALE", ["da", "lieu"]], ["bs tim mạch nam", "MALE", ["tim", "mach"]], ["khám phụ nữ", null, ["kham", "phu", "nu"]], ["bác sĩ Nam", null, ["nam"]]] as const) {
    const parsed = parseSearchText(text);
    assert.deepEqual([parsed.gender, parsed.tokens], [gender, [...tokens]], text);
  }
  assert.equal(parseSearchText("khoa nhi").wholeQuery, "khoa & nhi");
  assert.equal(parseSearchText("tim ma").wholeQuery, "");
  assert.deepEqual(parseSearchText("khám tổng quát giá bao nhiêu").nearTokens, ["kham", "tong", "quat"]);
  const near = parseSearchText("khám mắt cho bé");
  assert.deepEqual([near.nearTokens, near.nearMinimum], [["kham", "mat", "be"], 2]);
});

test("chữ xưng hô trước tên chỉ cho biết đang tìm bác sĩ, không phải từ khóa", () => {
  for (const text of ["bs tâm", "Bác sĩ Tâm", "ThS.BS Tâm", "BS.CKII Tâm"]) {
    const parsed = parseSearchText(text);
    assert.deepEqual([parsed.forDoctor, parsed.tokens], [true, ["tam"]], text);
  }
  assert.deepEqual([parseSearchText("bác sĩ").forDoctor, parseSearchText("bác sĩ").tokens], [false, ["bac", "si"]]);
  assert.equal(parseSearchText("tim mạch").forDoctor, false);
});
