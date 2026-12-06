import assert from "node:assert/strict";
import { test } from "node:test";

import { legacyDoctorSlug } from "../legacy-doctor-slug";

test("địa chỉ bác sĩ cũ có số thứ tự hoặc đã đổi tên quy về địa chỉ mới", () => {
  assert.equal(legacyDoctorSlug("tran-hong-vy-24"), "tran-hong-vy");
  assert.equal(legacyDoctorSlug("dang-thu-ha-1"), "dang-thu-ha");
  assert.equal(legacyDoctorSlug("gvhd-phan-thi-the-role-bs"), "phan-thi-the");
  assert.equal(legacyDoctorSlug("vu-duc-thanh"), null);
  assert.equal(legacyDoctorSlug("24"), null);
});
