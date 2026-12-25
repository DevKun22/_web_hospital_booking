import assert from "node:assert/strict";
import test from "node:test";
import { countCheck, countOptions, receiptCheck } from "../stock-entry";

const receipt = (over: object) => receiptCheck({ quantity: "50", batch: "", expiry: "", stock: 480, today: "2026-12-25", ...over });

test("nhập thuốc: tính tồn sau khi nhập và chặn khi khai thiếu", () => {
  assert.deepEqual(receipt({}), { block: "", warning: "", after: 530 });
  assert.equal(receipt({ quantity: "0" }).after, null);
  assert.match(receipt({ quantity: "1,5" }).block, /số lượng/);
  assert.match(receipt({ batch: "A1" }).block, /cả số lô và hạn dùng/);
});

test("nhập thuốc: lô hết hạn bị chặn, lô gần hết hạn chỉ nhắc", () => {
  assert.match(receipt({ batch: "A1", expiry: "2026-12-24" }).block, /hết hạn/);
  assert.equal(receipt({ batch: "A1", expiry: "2026-12-31" }).block, "");
  assert.match(receipt({ batch: "A1", expiry: "2026-12-31" }).warning, /còn 6 ngày/);
  assert.equal(receipt({ batch: "A1", expiry: "2027-12-31" }).warning, "");
});

test("kiểm kê: hệ thống tự tính phần chênh của đúng lô", () => {
  assert.deepEqual(countCheck("95", 100), { delta: -5, block: "" });
  assert.deepEqual(countCheck("0", 20), { delta: -20, block: "" });
  assert.match(countCheck("100", 100).block, /khớp/);
  assert.match(countCheck("-1", 100).block, /từ 0/);
  assert.match(countCheck("5").block, /Đang tải/);
});

test("kiểm kê: chỉ hiện phần chưa gắn lô khi còn hàng hoặc chưa có lô nào", () => {
  const lot = { id: "l1", batchNumber: "A1", expiryDate: "2027-01-20", quantity: 20 };
  assert.deepEqual(countOptions({ items: [lot], summary: { unbatchedQuantity: 0 } }).map((item) => item.label), ["Lô A1, hạn 20/01/2027"]);
  assert.deepEqual(countOptions({ items: [lot], summary: { unbatchedQuantity: 5 } }).map((item) => item.quantity), [20, 5]);
  assert.deepEqual(countOptions({ items: [], summary: { unbatchedQuantity: 0 } }).map((item) => item.id), [""]);
});
