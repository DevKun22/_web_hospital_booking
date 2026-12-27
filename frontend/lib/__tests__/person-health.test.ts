import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changesHealth, declaresNone, missingPersonInfo } from "../person-health";

describe("thông tin sức khỏe trong hồ sơ", () => {
  const saved = { allergies: "Tôm", medicalHistory: "", familyHistory: "" };
  it("nhận ra câu nói là không có, câu nói thêm thì giữ nguyên", () => {
    for (const text of ["Không có", "không", " Không dị ứng. "]) assert.equal(declaresNone(text), true, text);
    for (const text of ["", "Không rõ", "Không ăn được tôm"]) assert.equal(declaresNone(text), false, text);
  });
  it("chỉ hỏi đồng ý khi có nội dung mới", () => {
    assert.equal(changesHealth(saved, saved), false);
    assert.equal(changesHealth({ ...saved, allergies: "" }, saved), false);
    assert.equal(changesHealth({ ...saved, familyHistory: "Không có" }, saved), true);
  });
  it("nêu đúng mục còn thiếu", () => {
    assert.deepEqual(missingPersonInfo({ dateOfBirth: null, gender: "" }), ["ngày sinh", "giới tính"]);
    assert.deepEqual(missingPersonInfo({ dateOfBirth: "2019-01-01", gender: "MALE" }), []);
  });
});
