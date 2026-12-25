import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { autoQuantity, buildPreview, emptyDosing, parseDosing, validateDosing, buildDosagePayload, buildDurationPayload, buildFrequencyPayload } from "../prescription-dosing";

const form = (patch: Partial<typeof emptyDosing>) => ({ ...emptyDosing, unit: "viên", ...patch });

describe("kê đơn: cách dùng thuốc", () => {
  it("tự tính số lượng = liều × lần × ngày, làm tròn lên", () => {
    assert.equal(autoQuantity(form({ dose: "1", freqId: "2", days: "7" })), 14);
    assert.equal(autoQuantity(form({ dose: "0,5", freqId: "3", days: "5" })), 8);
    assert.equal(autoQuantity(form({ dose: "2", freqId: "q8", days: "3" })), 18);
    assert.equal(autoQuantity(form({ dose: "1", freqId: "prn", days: "3" })), null);
    assert.equal(autoQuantity(form({ dose: "", freqId: "2", days: "7" })), null);
    assert.equal(autoQuantity(form({ freqId: "custom", customPerDay: "3", days: "4" })), 12);
  });

  it("đọc lại chuỗi đã lưu và giữ nguyên giá trị cũ không đọc được", () => {
    const parsed = parseDosing({ dosage: "2 viên", frequency: "3 lần/ngày", duration: "7 ngày", unit: "viên" });
    assert.deepEqual([parsed.dose, parsed.freqId, parsed.days], ["2", "3", "7"]);
    const legacy = parseDosing({ dosage: "nửa viên", frequency: "sáng tối", duration: "một tuần", unit: "viên" });
    assert.equal(buildDosagePayload(legacy), "nửa viên");
    assert.equal(buildFrequencyPayload(legacy), "sáng tối");
    assert.equal(buildDurationPayload(legacy), "một tuần");
  });

  it("liều khác đơn vị kho: giữ nguyên liều, không tự nhân ra số lượng", () => {
    const syrup = parseDosing({ dosage: "10 ml", frequency: "2 lần/ngày", duration: "7 ngày", unit: "chai", medicineId: "m1" });
    assert.deepEqual([syrup.dose, syrup.unit, syrup.stockUnit], ["10", "ml", "chai"]);
    assert.equal(buildDosagePayload(syrup), "10 ml");
    assert.equal(autoQuantity(syrup), null);
    assert.match(validateDosing(syrup, { quantity: "1", buyOutside: false }).quantityWarning ?? "", /theo chai/);
    const sachet = parseDosing({ dosage: "1 gói", frequency: "2 lần/ngày", duration: "2 ngày", unit: "gói", medicineId: "m2" });
    assert.equal(autoQuantity(sachet), 4);
    assert.equal(validateDosing(sachet, { quantity: "4", buyOutside: false }).quantityWarning, undefined);
  });

  it("dữ liệu gửi đi và câu xem trước", () => {
    const f = form({ dose: "1", freqId: "2", days: "7" });
    assert.equal(buildDosagePayload(f), "1 viên");
    assert.equal(buildFrequencyPayload(f), "2 lần/ngày");
    assert.equal(buildDurationPayload(f), "7 ngày");
    assert.equal(buildPreview(f, "Uống sau ăn"), "Mỗi lần 1 viên, 2 lần/ngày, trong 7 ngày. Uống sau ăn");
  });

  it("kiểm tra từng ô; mua ngoài không bắt buộc số lượng", () => {
    const empty = validateDosing(form({}), { quantity: "", buyOutside: false });
    assert.ok(empty.dose && empty.days && empty.frequency && empty.quantity);
    const ok = validateDosing(form({ dose: "1", freqId: "1", days: "5" }), { quantity: "5", buyOutside: false });
    assert.deepEqual(ok, {});
    assert.equal(validateDosing(form({ dose: "1", freqId: "1", days: "5" }), { quantity: "", buyOutside: true }).quantity, undefined);
    assert.ok(validateDosing(form({ dose: "1", freqId: "2", days: "5" }), { quantity: "4", buyOutside: false }).quantityWarning);
  });
});
