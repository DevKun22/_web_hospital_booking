import assert from "node:assert/strict";
import test from "node:test";
import { ServerApiError, serverApiRequest } from "../server-api";

test("API máy chủ giữ trạng thái 404 và 503 để trang phân biệt không tồn tại với tạm gián đoạn", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch");
  for (const status of [404, 503]) {
    fetchMock.mock.mockImplementation(async () => Response.json({ success: false, message: "Không tải được" }, { status }));
    await assert.rejects(serverApiRequest("/departments/example/overview"), error => error instanceof ServerApiError && error.status === status);
  }
});

test("API máy chủ không biến timeout thành lỗi 404 và vẫn đọc dữ liệu thành công", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch", async () => { throw new DOMException("Timeout", "TimeoutError"); });
  await assert.rejects(serverApiRequest("/departments/example/overview"), error => error instanceof DOMException && error.name === "TimeoutError");
  fetchMock.mock.mockImplementation(async () => Response.json({ success: true, data: { id: "department-1" } }));
  assert.deepEqual(await serverApiRequest("/departments/example/overview"), { id: "department-1" });
});
