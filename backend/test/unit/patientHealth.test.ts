import assert from "node:assert/strict";
import test from "node:test";
import { assertHealthConsent, insuranceDataOf } from "../../src/utils/patientHealth.js";

const code = "DN4010123456789";
const saved = { hasBHYT: true, healthInsuranceCode: code };
const none = { hasBHYT: false, healthInsuranceCode: null };
const codeOf = (error: unknown) => (error as { code?: string }).code;

test("có thẻ BHYT thì phải có mã, dù là hồ sơ bản thân hay người thân", () => {
  for (const run of [
    () => insuranceDataOf({ hasBHYT: true }, null),
    () => insuranceDataOf({ hasBHYT: true, healthInsuranceCode: " " }, saved),
    () => insuranceDataOf({ healthInsuranceCode: null }, saved),
  ]) assert.throws(run, (error) => codeOf(error) === "INSURANCE_CODE_REQUIRED");
});

test("lưu mã là đang dùng thẻ; sửa riêng nơi đăng ký giữ mã cũ; không dùng nữa thì xóa cả hai", () => {
  assert.deepEqual(insuranceDataOf({ healthInsuranceCode: code }, none), { hasBHYT: true, healthInsuranceCode: code, registeredHospital: undefined });
  assert.deepEqual(insuranceDataOf({ hasBHYT: true, registeredHospital: "BV A" }, saved), { hasBHYT: true, healthInsuranceCode: undefined, registeredHospital: "BV A" });
  assert.deepEqual(insuranceDataOf({ hasBHYT: false, healthInsuranceCode: code }, saved), { hasBHYT: false, healthInsuranceCode: null, registeredHospital: null });
  assert.deepEqual(insuranceDataOf({}, null), { hasBHYT: undefined, healthInsuranceCode: undefined, registeredHospital: undefined });
});

test("nội dung sức khỏe mới cần đồng ý một lần; giữ nguyên hoặc xóa thì không hỏi", () => {
  assert.throws(() => assertHealthConsent({ allergies: "Tôm" }, null), (error) => codeOf(error) === "HEALTH_CONSENT_REQUIRED");
  assert.equal(assertHealthConsent({ allergies: "Tôm", healthConsent: true }, null), true);
  assert.equal(assertHealthConsent({ allergies: "Tôm, cua" }, { allergies: "Tôm", consentedVersion: "2026-11" }), false);
  assert.equal(assertHealthConsent({ allergies: "Tôm" }, { allergies: "Tôm", consentedVersion: "v1" }), false);
  assert.equal(assertHealthConsent({ allergies: null }, { allergies: "Tôm", consentedVersion: "v1" }), false);
});
