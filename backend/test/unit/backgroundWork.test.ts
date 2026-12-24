import assert from "node:assert/strict";
import test from "node:test";

import { runInBackground, settleBackgroundWork } from "../../src/utils/backgroundWork.js";

test("việc nền không giữ chân nơi gọi, việc lỗi không làm hỏng việc khác, tắt máy chủ thì chờ đủ", async () => {
  const done: string[] = [];
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  runInBackground("chậm", async () => {
    await gate;
    done.push("chậm");
    runInBackground("nối tiếp", async () => done.push("nối tiếp"));
  });
  runInBackground("lỗi", async () => {
    throw new Error("thử lỗi");
  });
  assert.deepEqual(done, []);
  release();
  await settleBackgroundWork();
  assert.deepEqual(done, ["chậm", "nối tiếp"]);
});
