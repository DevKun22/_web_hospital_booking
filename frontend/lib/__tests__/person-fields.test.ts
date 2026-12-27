import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changedFields, citizenIdError, personNameError, phoneError, staffPasswordError } from "../person-fields";

// Cùng bộ ví dụ với backend/test/unit/inputFields.test.ts và mobile/test/person_fields_test.dart.
describe("quy tắc nhập thông tin cá nhân", () => {
  it("họ tên", () => {
    for (const name of ["An", "Nguyễn Văn An", "Y'Moan Ênuôl", "Lê Thị Mỹ-Hạnh"]) assert.equal(personNameError(name), "", name);
    for (const name of ["", "A", "q".repeat(60), "An".repeat(40), "!!! 123", "Nguyễn 2"]) assert.notEqual(personNameError(name), "", name);
  });

  it("số điện thoại và số CCCD", () => {
    for (const phone of ["0912345678", "+84912345678", "035 123 4567"]) assert.equal(phoneError(phone), "", phone);
    for (const phone of ["", "0000000000", "01234567890", "091234567"]) assert.notEqual(phoneError(phone), "", phone);
    for (const id of ["", "079215000001", "001099012345", "096200000001"]) assert.equal(citizenIdError(id), "", id);
    for (const id of ["0".repeat(15), "000000000000", "097200000001", "123456789"]) assert.notEqual(citizenIdError(id), "", id);
  });

  it("mật khẩu nhân sự từ 8 ký tự", () => {
    assert.notEqual(staffPasswordError("1234567"), "");
    assert.equal(staffPasswordError("12345678"), "");
  });

  it("chỉ gửi ô vừa đổi, giữ các ô luôn cần", () => {
    assert.deepEqual(changedFields({ a: "1", b: "2", c: true }, { a: "1", b: "x", c: true }, ["c"]), { b: "2", c: true });
  });
});
