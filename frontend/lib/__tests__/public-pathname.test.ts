import assert from "node:assert/strict";
import { test } from "node:test";

import { normalizePathname } from "../public-pathname";

test("đường dẫn trang chủ lúc máy chủ dựng sẵn (/index) và trên trình duyệt (/) là một", () => {
  assert.equal(normalizePathname("/index"), "/");
  assert.equal(normalizePathname("/"), "/");
  assert.equal(normalizePathname(null), "/");
  assert.equal(normalizePathname("/bac-si"), "/bac-si");
  assert.equal(normalizePathname("/index-khac"), "/index-khac");
});
