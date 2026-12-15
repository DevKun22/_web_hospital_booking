import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { checkQualityGates } from "./verify-quality-gates.mjs";

function valid() {
  return {
    changes: { result: "success", outputs: { backend: "true", frontend: "false", mobile: "false" } },
    guard: { result: "success" },
    backend: { result: "success" },
    frontend: { result: "skipped" },
    mobile: { result: "skipped" },
  };
}

test("PR chỉ đổi backend được bỏ qua frontend và mobile", () => {
  assert.deepEqual(checkQualityGates(valid()), []);
});
test("main hoặc đổi cấu hình CI phải qua cả ba phần", () => {
  const needs = valid();
  for (const name of ["backend", "frontend", "mobile"]) {
    needs.changes.outputs[name] = "true";
    needs[name].result = "success";
  }
  assert.deepEqual(checkQualityGates(needs), []);
});
for (const name of ["changes", "guard", "backend", "frontend", "mobile"]) {
  for (const result of ["failure", "cancelled", "skipped", undefined]) {
    test(`chặn ${name}=${result} khi job bắt buộc`, () => {
      const needs = valid();
      if (name in needs.changes.outputs) needs.changes.outputs[name] = "true";
      needs[name].result = result;
      assert.ok(checkQualityGates(needs).length);
    });
  }
}
test("chặn trường hợp ban đầu: changes lỗi và các phần bị bỏ qua", () => {
  const needs = valid();
  needs.changes = { result: "failure", outputs: {} };
  needs.backend.result = "skipped";
  assert.ok(checkQualityGates(needs).length);
});
for (const flag of [undefined, "", "yes", true]) {
  test(`chặn cờ thay đổi không hợp lệ: ${flag}`, () => {
    const needs = valid();
    needs.changes.outputs.backend = flag;
    assert.ok(checkQualityGates(needs).length);
  });
}
test("chặn job không được chọn nhưng đã chạy và lỗi", () => {
  const needs = valid();
  needs.frontend.result = "failure";
  assert.ok(checkQualityGates(needs).length);
});
test("chặn thiếu toàn bộ kết quả", () => {
  assert.ok(checkQualityGates(null).length);
});
test("CLI trả mã thoát theo kết quả, kể cả JSON lỗi", () => {
  const script = new URL("./verify-quality-gates.mjs", import.meta.url);
  for (const [input, status] of [[JSON.stringify(valid()), 0], ["{}", 1], ["bad json", 1]]) {
    const run = spawnSync(process.execPath, [fileURLToPath(script)], {
      env: { ...process.env, NEEDS_JSON: input }, encoding: "utf8",
    });
    assert.equal(run.status, status, run.stderr);
  }
});

