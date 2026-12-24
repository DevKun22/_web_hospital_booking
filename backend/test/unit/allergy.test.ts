import assert from "node:assert/strict";
import test from "node:test";
import { declaredAllergies } from "../../src/utils/allergy.js";

test("khai không có dị ứng thì không cảnh báo, câu có thông tin thì giữ nguyên", () => {
  for (const none of [null, undefined, "", "  ", "Không", "KHÔNG", "không có.", "Không có dị ứng", "-"]) assert.equal(declaredAllergies(none), null, String(none));
  for (const real of ["Penicillin", "Không rõ", "Không ăn được tôm", "Hải sản"]) assert.equal(declaredAllergies(` ${real} `), real);
});
