import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CASES_BY_DEPARTMENT, EXPERTISE_BY_DEPARTMENT, RETIRED_MEDICINE_CODES, SAMPLE_MEDICINES, drugQuantity } from "../../src/scripts/seedLoadCases.js";

const baseSource = readFileSync(new URL("../../src/scripts/seedClinicData.ts", import.meta.url), "utf8");
const codes = new Set([...SAMPLE_MEDICINES.map((item) => item.code), ...[...baseSource.matchAll(/code: "([A-Z0-9]+)"/g)].map((match) => match[1])]);
const all = Object.entries(CASES_BY_DEPARTMENT).flatMap(([department, cases]) => cases.map((item) => ({ department, ...item })));

test("mọi thuốc trong tình huống mẫu đều có trong danh mục và chưa bị ẩn", () => {
  for (const item of all) for (const drug of item.drugs ?? []) {
    assert.ok(codes.has(drug.code), `${item.diagnosis}: ${drug.code}`);
    assert.ok(!RETIRED_MEDICINE_CODES.includes(drug.code), drug.code);
  }
  assert.equal(new Set(SAMPLE_MEDICINES.map((item) => item.name)).size, SAMPLE_MEDICINES.length);
});

test("số lượng thuốc bằng liều nhân số lần nhân số ngày", () => {
  assert.equal(drugQuantity({ code: "X", dose: 2, perDay: 3, days: 5 }), 30);
  assert.equal(drugQuantity({ code: "X", dose: "1 giọt", perDay: 4, days: 7 }), 1);
  for (const item of all) for (const drug of item.drugs ?? []) {
    const unit = SAMPLE_MEDICINES.find((medicine) => medicine.code === drug.code)?.unit;
    if (unit) assert.equal(typeof drug.dose === "number", unit === "viên" || unit === "gói", `${item.diagnosis}: ${drug.code}`);
  }
});

test("tuổi và giới của tình huống phù hợp chuyên khoa", () => {
  for (const item of all) {
    assert.ok(item.ages[0] < item.ages[1]);
    if (item.department === "Khoa nhi") assert.ok(item.ages[1] <= 16, item.diagnosis);
    else assert.ok(item.ages[0] >= 18, item.diagnosis);
    if (item.department === "Khoa sản") assert.equal(item.gender, "FEMALE");
  }
});

test("mỗi chuyên khoa có tình huống khám thường, khám theo gói và thế mạnh bác sĩ", () => {
  for (const [department, cases] of Object.entries(CASES_BY_DEPARTMENT)) {
    assert.ok(cases.some((item) => item.inPackage) && cases.some((item) => !item.inPackage), department);
    assert.ok(EXPERTISE_BY_DEPARTMENT[department]?.length, department);
  }
});
