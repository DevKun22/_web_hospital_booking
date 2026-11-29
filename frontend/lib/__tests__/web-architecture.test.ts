import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";

// Luật kiến trúc của web, kiểm bằng cách đọc mã nguồn: tránh để nợ kỹ thuật quay lại sau đợt giảm tải.

const ROOT = process.cwd();
const DIRS = ["app", "components", "features", "lib"];

function files(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      files(full, out);
    } else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const all = DIRS.flatMap((dir) => files(join(ROOT, dir))).map((full) => ({ path: relative(ROOT, full).split(sep).join("/"), text: readFileSync(full, "utf8") }));
const isDashboard = (path: string) => path.startsWith("app/dashboard/") || path.startsWith("components/dashboard/");

test("thẻ <img> và luật no-img-element chỉ nằm ở SmartImage", () => {
  const offenders = all.filter((file) => file.path !== "components/ui/smart-image.tsx" && (/<img[\s>]/.test(file.text) || file.text.includes("no-img-element"))).map((file) => file.path);
  assert.deepEqual(offenders, []);
});

test("giao diện công khai không viết z-index bằng số rời, dùng bảng --z-*", () => {
  const offenders = all
    .filter((file) => !isDashboard(file.path) && !file.path.startsWith("components/ui/") && !file.path.startsWith("components/ds/"))
    .filter((file) => /\bz-\[\d{2,}\]|\bz-(?:3\d|[4-9]\d|1\d\d)\b/.test(file.text))
    .map((file) => file.path);
  assert.deepEqual(offenders, []);
});

test("tệp ngoài trang quản trị không vượt 500 dòng (trừ kiểu dữ liệu viết tay)", () => {
  const allowed = new Set(["lib/types.ts"]);
  const long = all.filter((file) => !isDashboard(file.path) && !allowed.has(file.path) && file.text.split("\n").length > 500).map((file) => file.path);
  assert.deepEqual(long, []);
});

test("có trang không tìm thấy và trang lỗi có thương hiệu", () => {
  const paths = new Set(all.map((file) => file.path));
  assert.ok(paths.has("app/not-found.tsx"));
  assert.ok(paths.has("app/error.tsx"));
});
