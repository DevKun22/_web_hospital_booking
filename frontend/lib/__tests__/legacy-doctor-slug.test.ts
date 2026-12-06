import assert from "node:assert/strict";
import { test } from "node:test";

import { LEGACY_DOCTOR_SLUGS, legacyDoctorSlug } from "../legacy-doctor-slug";

test("địa chỉ bác sĩ cũ có số thứ tự hoặc đã đổi tên quy về địa chỉ mới", () => {
  assert.equal(legacyDoctorSlug("tran-hong-vy-24"), "tran-hong-vy");
  assert.equal(legacyDoctorSlug("dang-thu-ha-1"), "dang-thu-ha");
  assert.equal(legacyDoctorSlug("gvhd-phan-thi-the-role-bs"), "phan-thi-the");
  assert.equal(legacyDoctorSlug("vu-duc-thanh"), null);
  assert.equal(legacyDoctorSlug("24"), null);
});

test("mọi địa chỉ cũ trong danh sách đều có địa chỉ mới khác và không trùng nhau", () => {
  const news = LEGACY_DOCTOR_SLUGS.map((slug) => legacyDoctorSlug(slug));
  assert.ok(news.every((value, index) => value && value !== LEGACY_DOCTOR_SLUGS[index]));
  assert.equal(new Set(news).size, news.length);
  assert.equal(LEGACY_DOCTOR_SLUGS.length, 31);
});
