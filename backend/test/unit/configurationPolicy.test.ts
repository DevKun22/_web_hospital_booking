import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findPolicyConflict, getPolicyDefaults, POLICY_LIMITS, type PolicyKey } from "../../src/config/configurationPolicy.js";

describe("ma trận cấu hình hệ thống", () => {
  const defaults = getPolicyDefaults({});
  it("giữ đủ 57 tham số trong bảy nhóm và mỗi tham số có mô tả và đơn vị", () => {
    const keys = Object.keys(POLICY_LIMITS) as PolicyKey[];
    assert.equal(keys.length, 57);
    assert.deepEqual([...new Set(keys.map((key) => POLICY_LIMITS[key].group))].sort(), ["api", "booking", "cache", "kun", "lifecycle", "otp", "sessions"]);
    for (const key of keys) {
      const field = POLICY_LIMITS[key];
      assert.ok(field.section && field.label && field.hint && field.unit, key);
      assert.ok(defaults[key] >= field.min && defaults[key] <= field.max, key);
    }
    assert.equal(findPolicyConflict(defaults, keys), undefined);
  });

  it("ngưỡng dự phòng không vượt ngưỡng thông thường", () => {
    const cases = [
      ["bookingRequestsPerActorFallback", "bookingRequestsPerActor"],
      ["bookingRequestsPerEmailFallback", "bookingRequestsPerEmail"],
      ["chatRequestsFallback", "chatRequestsPerMinute"],
      ["chatSessionMinuteFallback", "chatSessionRequestsPerMinute"],
      ["chatSessionDayFallback", "chatSessionRequestsPerDay"],
    ] as const;
    for (const [lower, upper] of cases) {
      const policy = { ...defaults, [lower]: defaults[upper] + 1 };
      assert.equal(findPolicyConflict(policy, [lower])?.lower, lower);
      assert.equal(findPolicyConflict(policy, [upper])?.upper, upper);
      assert.equal(findPolicyConflict(policy, ["bookingOpenDays"]), undefined);
    }
  });

  it("hiệu lực cookie nhân sự không dài hơn token truy cập", () => {
    assert.equal(findPolicyConflict({ ...defaults, dashboardAccessCookieSeconds: 600, dashboardAccessTokenSeconds: 300 }, ["dashboardAccessTokenSeconds"])?.lower, "dashboardAccessCookieSeconds");
    assert.equal(findPolicyConflict({ ...defaults, dashboardAccessCookieSeconds: 300, dashboardAccessTokenSeconds: 600 }, ["dashboardAccessCookieSeconds"]), undefined);
  });
});
