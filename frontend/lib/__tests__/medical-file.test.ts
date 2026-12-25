import assert from "node:assert/strict";
import test from "node:test";
import { fileSizeText, isImageFile, medicalFileProblem } from "../medical-file";

test("tệp kết quả khám: chỉ nhận PDF và ảnh, có dữ liệu, tối đa 10 MB", () => {
  assert.equal(medicalFileProblem({ size: 1000, type: "application/pdf" }), "");
  assert.equal(medicalFileProblem({ size: 10 * 1024 * 1024, type: "image/png" }), "");
  assert.match(medicalFileProblem({ size: 10 * 1024 * 1024 + 1, type: "image/png" }), /10 MB/);
  assert.match(medicalFileProblem({ size: 0, type: "image/png" }), /không có dữ liệu/);
  assert.match(medicalFileProblem({ size: 10, type: "text/html" }), /PDF/);
});

test("tệp kết quả khám: nhận biết ảnh và ghi dung lượng dễ đọc", () => {
  assert.equal(isImageFile({ type: "image/webp" }), true);
  assert.equal(isImageFile({ type: "application/pdf" }), false);
  assert.equal(fileSizeText(340 * 1024), "340 KB");
  assert.equal(fileSizeText(1536 * 1024), "1,5 MB");
});
