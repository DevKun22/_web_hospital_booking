import assert from "node:assert/strict";
import test from "node:test";
import { withoutRepeatedStrength } from "../../src/utils/medicineName.js";
import { NO_BILLING, prescriptionNoteOf, prescriptionStateOf } from "../../src/utils/prescriptionState.js";

const state = (over: { status?: string; dispenseStatus?: string; lines?: string[] }, billing = {}, coverage: { covered: boolean; invoiceStatus: string | null } | null = null) =>
  prescriptionStateOf(
    { status: over.status ?? "ISSUED", dispenseStatus: over.dispenseStatus ?? "NOT_DISPENSED", items: (over.lines ?? ["PENDING"]).map((fulfillmentStatus) => ({ fulfillmentStatus })) },
    { ...NO_BILLING, ...billing },
    coverage,
  );

test("mỗi đơn thuốc có đúng một tình trạng nhìn từ phía người khám", () => {
  assert.equal(state({ status: "CANCELLED", lines: ["OUTSIDE"] }), "CANCELLED");
  assert.equal(state({ lines: ["OUTSIDE", "OUTSIDE"] }), "SELF_BUY");
  assert.equal(state({ lines: ["OUTSIDE", "OUT_OF_STOCK"] }), "OUT_OF_STOCK");
  // Dược sĩ đã xử lý đơn mà không cấp dòng nào thì không được ghi "Đã nhận".
  assert.equal(state({ dispenseStatus: "DISPENSED", lines: ["OUTSIDE"] }), "SELF_BUY");
  assert.equal(state({ dispenseStatus: "DISPENSED", lines: ["DISPENSED", "OUTSIDE"] }), "DISPENSED");
  assert.equal(state({}, { collected: 5000 }, { covered: true, invoiceStatus: "PAID" }), "WAITING");
  assert.equal(state({}, { unpaid: 5000 }, { covered: false, invoiceStatus: "PAID" }), "UNPAID");
  assert.equal(state({}, {}, { covered: false, invoiceStatus: "UNPAID" }), "UNPAID");
  assert.equal(state({}, {}, { covered: false, invoiceStatus: null }), "PREPARING");
  // Hóa đơn đã hoàn mà thuốc chưa cấp: không đoán là còn được nhận.
  assert.equal(state({}, { refunded: 5000 }, { covered: false, invoiceStatus: "REFUNDED" }), "CONTACT");
});

test("tiền của đơn nói một dòng, khớp với tình trạng", () => {
  const note = (value: Parameters<typeof prescriptionNoteOf>[0], billing = {}, invoice: string | null = "PAID") => prescriptionNoteOf(value, { ...NO_BILLING, ...billing }, invoice);
  assert.equal(note("WAITING", { collected: 172000 }), "Đã trả 172.000 đ");
  assert.equal(note("CANCELLED", { collected: 99000, refundPending: 99000 }), "Chờ hoàn 99.000 đ");
  assert.equal(note("UNPAID", { unpaid: 5000, unpaidAtCounter: 5000 }), "Cần trả 5.000 đ tại quầy");
  assert.equal(note("SELF_BUY"), "Không tính vào hóa đơn");
  assert.equal(note("CONTACT", {}, "REFUNDED"), "Hóa đơn lần khám này đã hoàn tiền");
  assert.equal(note("CANCELLED"), null);
});

test("tên thuốc không lặp hàm lượng", () => {
  assert.equal(withoutRepeatedStrength("Acetylcystein 200 mg 200 mg"), "Acetylcystein 200 mg");
  assert.equal(withoutRepeatedStrength("Amoxicillin 500 mg"), "Amoxicillin 500 mg");
  assert.equal(withoutRepeatedStrength("Siro 5 ml 5 ml/lần"), "Siro 5 ml 5 ml/lần");
});
