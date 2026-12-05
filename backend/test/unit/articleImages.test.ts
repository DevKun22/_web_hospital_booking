import assert from "node:assert/strict";
import { test } from "node:test";
import { findArticleImages, stripArticleImages } from "../../src/utils/articleImages.js";

test("article images are found with their description and removed for text-only readers", () => {
  const content = 'Mở đầu\n\n![Hình một](https://res.cloudinary.com/a/1.jpg)\n\n[liên kết](/goi-kham) ![ ](https://res.cloudinary.com/a/2.jpg "chú")';
  assert.deepEqual(findArticleImages(content), [
    { alt: "Hình một", url: "https://res.cloudinary.com/a/1.jpg" },
    { alt: "", url: "https://res.cloudinary.com/a/2.jpg" },
  ]);
  assert.equal(stripArticleImages(content).includes("cloudinary"), false);
  assert.ok(stripArticleImages(content).includes("[liên kết](/goi-kham)"));
});
