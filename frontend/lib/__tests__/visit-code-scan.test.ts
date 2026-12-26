import assert from "node:assert/strict";
import test from "node:test";
import { visitCodeOf } from "../use-visit-code-scan";
import { appointmentNeedsCode, invoiceNeedsCode, prescriptionNeedsCode } from "../visit-code";

test("chỉ mã khám mới mở thẳng, tên và số điện thoại vẫn lọc như thường", () => {
  assert.equal(visitCodeOf(" bk20261228123456\n"), "BK20261228123456");
  for (const text of ["", "BK", "0900000001", "Bảo Kim", "BK Trần", "INV20261228123456"]) assert.equal(visitCodeOf(text), null, text);
});

test("chỉ thẻ còn việc tới quầy mới có nút mã", () => {
  assert.equal(appointmentNeedsCode("CONFIRMED", false), true);
  assert.equal(appointmentNeedsCode("CONFIRMED", true), false);
  for (const status of ["COMPLETED", "CANCELLED_BY_PATIENT", "NO_SHOW", "RESCHEDULED"]) assert.equal(appointmentNeedsCode(status, false), false, status);
  assert.equal(invoiceNeedsCode({ status: "UNPAID" }), true);
  assert.equal(invoiceNeedsCode({ status: "PAID", supplementDue: 5000 }), true);
  assert.equal(invoiceNeedsCode({ status: "PAID", supplementDue: 0 }), false);
  assert.equal(invoiceNeedsCode({ status: "REFUNDED" }), false);
  assert.equal(prescriptionNeedsCode("WAITING"), true);
  for (const state of ["UNPAID", "PREPARING", "DISPENSED", "SELF_BUY", "CANCELLED"]) assert.equal(prescriptionNeedsCode(state), false, state);
});
