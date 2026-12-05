import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchAllPages, MAX_PAGES } from "@/lib/fetch-all-pages";

describe("tải đủ mọi trang", () => {
  it("gộp tới trang cuối", async () => {
    const asked: number[] = [];
    const items = await fetchAllPages(async (page) => {
      asked.push(page);
      return { data: [page * 10, page * 10 + 1], meta: { hasNextPage: page < 3 } };
    });
    assert.deepEqual(asked, [1, 2, 3]);
    assert.deepEqual(items, [10, 11, 20, 21, 30, 31]);
  });

  it("thiếu meta thì dừng ở trang đầu", async () => {
    assert.deepEqual(await fetchAllPages(async () => ({ data: [1] })), [1]);
  });

  it("báo lỗi thay vì cắt im lặng khi vượt trần", async () => {
    let calls = 0;
    await assert.rejects(
      fetchAllPages(async () => {
        calls += 1;
        return { data: [calls], meta: { hasNextPage: true } };
      }),
    );
    assert.equal(calls, MAX_PAGES);
  });
});
