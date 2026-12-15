import assert from "node:assert/strict";
import test from "node:test";

import { AppError } from "../../src/utils/appError.js";
import { isTransactionConflict, runWithConflictRetry } from "../../src/utils/serializableRetry.js";

const conflict = () => Object.assign(new Error("Transaction failed due to a write conflict or a deadlock"), { code: "P2034" });
const noWait = { delayMs: () => 0, sleep: async () => {} };

test("nhận ra xung đột ghi của Prisma (mã P2034 hoặc nguyên nhân TransactionWriteConflict)", () => {
  assert.equal(isTransactionConflict(conflict()), true);
  assert.equal(isTransactionConflict({ cause: { kind: "TransactionWriteConflict" } }), true);
  assert.equal(isTransactionConflict({ cause: { kind: "postgres", code: "40P01" } }), true);
  assert.equal(isTransactionConflict({ cause: { kind: "postgres", code: "23505" } }), false);
  assert.equal(isTransactionConflict({ code: "P2002" }), false);
  assert.equal(isTransactionConflict({ cause: null }), false);
  assert.equal(isTransactionConflict(new Error("khác")), false);
  assert.equal(isTransactionConflict(null), false);
});

test("xung đột rồi thành công: thử lại tới khi được, kết quả trả về như bình thường", async () => {
  let calls = 0;
  const waits: number[] = [];
  const result = await runWithConflictRetry(
    async () => {
      calls += 1;
      if (calls < 4) throw conflict();
      return "xong";
    },
    { delayMs: (attempt) => attempt * 10, sleep: async (ms) => void waits.push(ms) },
  );
  assert.equal(result, "xong");
  assert.equal(calls, 4);
  // Mỗi lần thử lại có chờ, và thời gian chờ tăng dần để hai bên xung đột lệch nhau.
  assert.deepEqual(waits, [10, 20, 30]);
});

test("xung đột mãi: trả lỗi 409 dễ hiểu, không để lỗi thô của cơ sở dữ liệu lọt ra thành 500", async () => {
  let calls = 0;
  await assert.rejects(
    runWithConflictRetry(
      async () => {
        calls += 1;
        throw conflict();
      },
      { attempts: 3, ...noWait },
    ),
    (error: unknown) => error instanceof AppError && error.statusCode === 409 && error.code === "TRANSACTION_CONFLICT" && /thử lại/.test(error.message),
  );
  assert.equal(calls, 3);
});

test("lỗi khác (kể cả lỗi nghiệp vụ 409) đi thẳng ra, không thử lại", async () => {
  let calls = 0;
  const business = new AppError("Không thể bỏ quản trị viên cuối cùng", 409);
  await assert.rejects(
    runWithConflictRetry(async () => {
      calls += 1;
      throw business;
    }, noWait),
    (error: unknown) => error === business,
  );
  assert.equal(calls, 1);
});

test("số lần thử không hợp lệ bị từ chối trước khi chạy giao dịch", async () => {
  for (const attempts of [0, -1, 1.5, NaN, Infinity]) {
    await assert.rejects(runWithConflictRetry(async () => {
      assert.fail("Giao dịch không được chạy");
    }, { attempts }), RangeError);
  }
});

test("lần đầu thành công thì giữ kết quả và không chờ", async () => {
  const value = { id: "staff-1" };
  const result = await runWithConflictRetry(async () => value, {
    sleep: async () => { assert.fail("Không cần chờ"); },
  });
  assert.equal(result, value);
});
