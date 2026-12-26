import assert from "node:assert/strict";
import test from "node:test";
import { articleImageState, dropForeignImages, imageAltText, readPastedContent } from "../article-paste";

const png = { type: "image/png" };
const own = '<img src="https://res.cloudinary.com/demo/a.jpg" alt="Ảnh trong kho">';
const foreign = '<img src="https://trang-khac.vn/a.jpg">';

test("chỉ có ảnh thì chèn ảnh, kể cả khi trình duyệt gửi kèm thẻ ảnh của trang khác", () => {
  assert.deepEqual(readPastedContent("", "", [png]), { kind: "images", files: [png] });
  assert.equal(readPastedContent(`<html><body><!--StartFragment-->${foreign}<!--EndFragment--></body></html>`, "", [png]).kind, "images");
  assert.deepEqual(readPastedContent("", "", [png, png, { type: "text/plain" }]), { kind: "images", files: [png, png] });
});

test("có chữ thì dán chữ và đếm số ảnh ngoài bị bỏ", () => {
  assert.deepEqual(readPastedContent(`<p>Tập thể dục</p>${foreign}${own}${foreign}`, "Tập thể dục", [png]), { kind: "default", droppedImages: 2 });
  assert.deepEqual(readPastedContent("", "chỉ chữ", []), { kind: "default", droppedImages: 0 });
});

test("ảnh đã nằm trong kho thì dán lại như thường, ảnh ngoài bị gỡ", () => {
  assert.equal(readPastedContent(own, "", [png]).kind, "default");
  assert.equal(dropForeignImages(`<p>a</p>${foreign}${own}`), `<p>a</p>${own}`);
});

test("biết bài còn ảnh tải dở và ảnh thiếu mô tả", () => {
  assert.deepEqual(articleImageState("Chữ\n\n![](blob:http://a/1)\n\n![Đủ](https://res.cloudinary.com/a.jpg)"), { uploading: true, missingAlt: 1 });
  assert.deepEqual(articleImageState("![Đủ](https://res.cloudinary.com/a.jpg)\n\nblob: chỉ là chữ"), { uploading: false, missingAlt: 0 });
  assert.equal(imageAltText(" Tập [sáng]\n sớm "), "Tập sáng sớm");
});
