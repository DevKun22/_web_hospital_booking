import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { insuranceCodeError, isInsuranceCode, normalizeInsuranceCode, patientInsuranceText } from "@/lib/health-insurance";

describe("mã thẻ BHYT", () => {
  it("nhận ba dạng thật, chặn mã sai như máy chủ", () => {
    assert.equal(normalizeInsuranceCode(" dn 4 01 0123456789 "), "DN4010123456789");
    for (const code of ["dn4 010123456789", "0123456789", "079215000001"]) assert.equal(isInsuranceCode(code), true, code);
    for (const code of ["DN6010123456789", "DN401012345678", "12345678", "AA999999", "D14010123456789"]) assert.equal(isInsuranceCode(code), false, code);
  });
  it("báo đúng câu cho ô trống và ô sai", () => {
    assert.match(insuranceCodeError(" "), /Nhập mã thẻ/);
    assert.match(insuranceCodeError("123"), /2 chữ và 13 số/);
    assert.equal(insuranceCodeError("DN4010123456789"), "");
  });
  it("chưa đối chiếu thì không nói là được áp dụng", () => {
    assert.doesNotMatch(patientInsuranceText("UNCHECKED"), /áp dụng/);
    assert.match(patientInsuranceText("REJECTED", "Thẻ hết hạn"), /Thẻ hết hạn/);
  });
});
