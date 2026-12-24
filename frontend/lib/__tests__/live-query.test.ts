import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { refreshQueries, showUpdatedItem } from "../live-query";

describe("sau khi lưu: màn hình đổi ngay, không đợi tải lại", () => {
  it("dòng vừa lưu nhận trạng thái mới ở mọi trang danh sách, dòng khác và thông tin sẵn có giữ nguyên", () => {
    const client = new QueryClient();
    const key = ["dashboard", "invoices"];
    client.setQueryData([...key, { page: 1 }], { items: [{ id: "a", status: "UNPAID", note: "x" }, { id: "b", status: "UNPAID" }], total: 2 });
    client.setQueryData([...key, "summary"], { unpaid: 2 });
    showUpdatedItem(client, key, { id: "a", status: "PAID" });
    assert.deepEqual(client.getQueryData([...key, { page: 1 }]), { items: [{ id: "a", status: "PAID", note: "x" }, { id: "b", status: "UNPAID" }], total: 2 });
    assert.deepEqual(client.getQueryData([...key, "summary"]), { unpaid: 2 });
    client.clear();
  });

  it("tải lại danh sách không giữ chân thao tác", async () => {
    const client = new QueryClient();
    let loads = 0;
    let release = () => {};
    const observer = new QueryObserver(client, {
      queryKey: ["ds"],
      queryFn: () => (loads++ === 0 ? Promise.resolve(1) : new Promise<number>((resolve) => { release = () => resolve(2); })),
    });
    const stop = observer.subscribe(() => {});
    await client.ensureQueryData({ queryKey: ["ds"], queryFn: () => 1 });
    await refreshQueries(client, [["ds"]]);
    assert.equal(loads, 2);
    assert.equal(client.getQueryData(["ds"]), 1);
    release();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(client.getQueryData(["ds"]), 2);
    stop();
    client.clear();
  });
});
