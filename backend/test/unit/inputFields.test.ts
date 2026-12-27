import assert from "node:assert/strict";
import test from "node:test";
import { birthDateField, bloodTypeField, citizenIdField, heightField, isCitizenId, optionalText, personNameField, phoneField, weightField } from "../../src/validations/fields.js";
import { createAppointmentSchema } from "../../src/validations/appointment.validation.js";
import { createPrescriptionItemSchema } from "../../src/validations/prescription.validation.js";
import { createPackageSchema } from "../../src/validations/package.validation.js";
import { createDashboardUserSchema } from "../../src/validations/dashboardUser.validation.js";
import { parseDateOnly } from "../../src/utils/time.js";

const ok = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) => schema.safeParse(value).success;

// Cùng bộ ví dụ với frontend/lib/__tests__/person-fields.test.ts và mobile/test/person_fields_test.dart.
test("họ tên, số điện thoại và số CCCD nhận giá trị thật, từ chối giá trị vô nghĩa", () => {
  for (const name of ["An", "Nguyễn Văn An", "Y'Moan Ênuôl", "Lê Thị Mỹ-Hạnh"]) assert.ok(ok(personNameField, name), name);
  for (const name of ["", "A", "q".repeat(60), "An".repeat(40), "!!! 123", "Nguyễn 2", "q".repeat(100_000)]) assert.ok(!ok(personNameField, name), name.slice(0, 20));
  assert.equal(personNameField.parse("  Nguyễn   Văn  An "), "Nguyễn Văn An");
  for (const phone of ["0912345678", "+84912345678", "035 123 4567"]) assert.ok(ok(phoneField, phone), phone);
  for (const phone of ["", "0000000000", "01234567890", "091234567"]) assert.ok(!ok(phoneField, phone), phone);
  assert.equal(phoneField.parse("035 123 4567"), "0351234567");
  for (const id of ["079215000001", "001099012345", "096200000001"]) assert.ok(isCitizenId(id), id);
  for (const id of ["0".repeat(15), "000000000000", "097200000001", "123456789", "khongphaiso"]) assert.ok(!ok(citizenIdField, id), id);
  assert.equal(citizenIdField.parse(""), null);
  assert.equal(citizenIdField.parse(undefined), undefined);
});

test("ngày sinh, nhóm máu, chiều cao, cân nặng nằm trong khoảng có thật", () => {
  for (const date of ["1900-01-01", "2020-02-29", null]) assert.ok(ok(birthDateField, date), String(date));
  for (const date of ["1899-12-31", "2099-01-01", "2021-02-29", "31/12/2000"]) assert.ok(!ok(birthDateField, date), date);
  for (const type of ["O", "AB+", null]) assert.ok(ok(bloodTypeField, type));
  assert.ok(!ok(bloodTypeField, "xyz"));
  assert.deepEqual([50, 180].map((value) => ok(heightField, value)), [true, true]);
  assert.deepEqual([0.5, 300].map((value) => ok(heightField, value)), [false, false]);
  assert.deepEqual([3.2, 0.1, 500].map((value) => ok(weightField, value)), [true, false, false]);
  assert.throws(() => parseDateOnly("2020-02-31"));
});

test("đặt lịch, đơn thuốc, gói khám và nhân sự đều có giới hạn", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const booking = { departmentId: id, doctorId: id, timeSlotId: id, patientName: "Nguyễn Văn An", patientPhone: "0912345678", patientEmail: "an@example.test" };
  assert.ok(ok(createAppointmentSchema, booking));
  for (const bad of [{ reason: "a".repeat(501) }, { cccd: "abc" }, { address: "a".repeat(301) }, { medicalHistory: "a".repeat(5001) }, { dateOfBirth: "2099-01-01" }]) assert.ok(!ok(createAppointmentSchema, { ...booking, ...bad }), Object.keys(bad)[0]);
  assert.ok(ok(createPrescriptionItemSchema, { medicineName: "Thuốc thử", quantity: 1000 }));
  assert.ok(!ok(createPrescriptionItemSchema, { medicineName: "Thuốc thử", quantity: 1001 }));
  assert.ok(!ok(createPackageSchema, { name: "Gói thử", basePrice: 5_000_000_000 }));
  const staff = { fullName: "Trần An", email: "an@example.test", role: "STAFF" };
  assert.deepEqual(["1234567", "12345678"].map((password) => ok(createDashboardUserSchema, { ...staff, password })), [false, true]);
  const long = optionalText("Địa chỉ", 300).safeParse("a".repeat(301));
  assert.equal(long.error?.issues[0].message, "Địa chỉ tối đa 300 ký tự.");
});

test("quy tắc không tự ghi câu báo lỗi vẫn trả câu tiếng Việt", () => {
  const messages = (schema: { safeParse(value: unknown): { error?: { issues: { path: PropertyKey[]; message: string }[] } } }, value: unknown) =>
    Object.fromEntries((schema.safeParse(value).error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]));
  const empty = messages(createAppointmentSchema, {});
  assert.equal(empty.doctorId, "Thiếu thông tin bắt buộc.");
  assert.equal(empty.patientName, "Vui lòng nhập họ tên.");
  assert.equal(messages(createAppointmentSchema, { doctorId: 5 }).doctorId, "Thông tin chưa đúng định dạng.");
  for (const schema of [createAppointmentSchema, createPrescriptionItemSchema, createPackageSchema, createDashboardUserSchema]) {
    for (const value of [undefined, {}, 5]) {
      for (const message of Object.values(messages(schema, value))) assert.doesNotMatch(message, /Invalid|expected|received/i);
    }
  }
});
