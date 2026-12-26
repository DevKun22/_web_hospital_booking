import assert from "node:assert/strict";
import test from "node:test";
import { dropForeignImages, readPastedContent } from "../article-paste";

const png = { type: "image/png" };
const own = '<img src="https://res.cloudinary.com/demo/a.jpg" alt="Ảnh trong kho">';
const foreign = '<img src="https://trang-khac.vn/a.jpg">';

test("chỉ có ảnh thì chèn ảnh, kể cả khi trình duyệt gửi kèm thẻ ảnh của trang khác", () => {
  assert.deepEqual(readPastedContent("", "", [png]), { kind: "image", file: png, skipped: 0 });
  assert.equal(readPastedContent(`<html><body><!--StartFragment-->${foreign}<!--EndFragment--></body></html>`, "", [png]).kind, "image");
  assert.deepEqual(readPastedContent("", "", [png, png, { type: "text/plain" }]), { kind: "image", file: png, skipped: 1 });
});

test("có chữ thì dán chữ và đếm số ảnh ngoài bị bỏ", () => {
  assert.deepEqual(readPastedContent(`<p>Tập thể dục</p>${foreign}${own}${foreign}`, "Tập thể dục", [png]), { kind: "default", droppedImages: 2 });
  assert.deepEqual(readPastedContent("", "chỉ chữ", []), { kind: "default", droppedImages: 0 });
});

test("ảnh đã nằm trong kho thì dán lại như thường, ảnh ngoài bị gỡ", () => {
  assert.equal(readPastedContent(own, "", [png]).kind, "default");
  assert.equal(dropForeignImages(`<p>a</p>${foreign}${own}`), `<p>a</p>${own}`);
});
