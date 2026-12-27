import assert from "node:assert/strict";
import test from "node:test";
import { coverageRateOf, insuranceCodeField, insuranceStatusOf, isInsuranceCode, normalizeInsuranceCode } from "../../src/utils/healthInsurance.js";

test("mã thẻ BHYT: nhận ba dạng thật, bỏ dấu cách và viết hoa, chặn mã sai", () => {
  assert.equal(normalizeInsuranceCode(" dn 4 01 0123456789 "), "DN4010123456789");
  for (const code of ["DN4010123456789", "0123456789", "079215000001"]) assert.equal(isInsuranceCode(code), true, code);
  for (const code of ["DN6010123456789", "DN401012345678", "12345678", "AA999999", "D14010123456789"]) assert.equal(isInsuranceCode(code), false, code);
  assert.equal(insuranceCodeField.parse("dn4-010123456789"), "DN4010123456789");
  assert.equal(insuranceCodeField.parse(null), null);
  assert.equal(insuranceCodeField.safeParse("12345678").success, false);
});

test("mức hưởng đọc từ ký tự thứ ba, mã chỉ có số thì không suy ra", () => {
  assert.deepEqual(["DN4010123456789", "HN3010123456789", "TE1010123456789", "0123456789", null].map(coverageRateOf), [80, 95, 100, null, null]);
});

test("tình trạng thẻ: chưa đối chiếu, đã đối chiếu, không áp dụng", () => {
  const at = new Date();
  assert.equal(insuranceStatusOf(null), "NONE");
  assert.equal(insuranceStatusOf({ hasBHYT: true, insuranceCheckedAt: null, insuranceRejectReason: null }), "UNCHECKED");
  assert.equal(insuranceStatusOf({ hasBHYT: true, insuranceCheckedAt: at, insuranceRejectReason: null }), "VERIFIED");
  assert.equal(insuranceStatusOf({ hasBHYT: true, insuranceCheckedAt: at, insuranceRejectReason: "Thẻ hết hạn" }), "REJECTED");
});
