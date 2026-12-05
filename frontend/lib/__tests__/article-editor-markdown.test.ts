import assert from "node:assert/strict";
import { test } from "node:test";
import Image from "@tiptap/extension-image";
import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

import { parseMarkdown } from "../markdown";

// Trình soạn lưu Markdown, trang công khai đọc Markdown: ảnh chèn trong trình soạn phải ra đúng dạng bộ đọc hiểu.
test("ảnh trong trình soạn đi một vòng qua Markdown mà không mất địa chỉ và mô tả", () => {
  const manager = new MarkdownManager({ extensions: [StarterKit, Image.configure({ inline: false })] });
  const source = "## Mục\n\nĐoạn trước\n\n![Hình minh họa](https://res.cloudinary.com/a/1.jpg)\n\nĐoạn sau";
  const markdown = manager.serialize(manager.parse(source));
  assert.deepEqual(parseMarkdown(markdown).map((block) => block.type), ["heading", "paragraph", "image", "paragraph"]);
  assert.ok(markdown.includes("![Hình minh họa](https://res.cloudinary.com/a/1.jpg)"), markdown);
});
