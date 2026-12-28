import assert from "node:assert/strict";
import test from "node:test";
import { packageCost } from "../../src/utils/packageCost.js";

test("giá gói lấy tổng hạng mục được bao gồm cộng phí dịch vụ, bỏ hạng mục tính thêm", () => {
  const items = [
    { price: 250_000, included: true },
    { price: 530_000, included: true },
    { price: 90_000, included: false },
  ];
  assert.deepEqual(packageCost({ basePrice: 1, serviceFee: 30_000, items }), { includedItemsTotal: 780_000, packagePrice: 780_000, total: 810_000 });
});

test("gói chưa khai giá từng hạng mục thì dùng giá gốc", () => {
  assert.equal(packageCost({ basePrice: 400_000, serviceFee: 20_000, items: [{ price: 0, included: true }] }).total, 420_000);
  assert.equal(packageCost({ basePrice: 400_000, serviceFee: 0 }).total, 400_000);
});
