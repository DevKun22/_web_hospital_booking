import assert from "node:assert/strict";
import { test } from "node:test";
import Image from "@tiptap/extension-image";
import { MarkdownManager } from "@tiptap/markdown";

import { articleTextExtensions } from "../article-editor-extensions";
import { parseInline, parseMarkdown, type InlineNode } from "../markdown";

// Trình soạn lưu Markdown, trang công khai đọc Markdown: ảnh chèn trong trình soạn phải ra đúng dạng bộ đọc hiểu.
test("ảnh trong trình soạn đi một vòng qua Markdown mà không mất địa chỉ và mô tả", () => {
  const manager = new MarkdownManager({ extensions: [...articleTextExtensions, Image.configure({ inline: false })] });
  const source = "## Mục\n\nĐoạn trước\n\n![Hình minh họa](https://res.cloudinary.com/a/1.jpg)\n\nĐoạn sau";
  const markdown = manager.serialize(manager.parse(source));
  assert.deepEqual(parseMarkdown(markdown).map((block) => block.type), ["heading", "paragraph", "image", "paragraph"]);
  assert.ok(markdown.includes("![Hình minh họa](https://res.cloudinary.com/a/1.jpg)"), markdown);
});

test("bảng, màu, gạch chân, xuống dòng lưu rồi mở lại không đổi và trang công khai đọc đúng", () => {
  const manager = new MarkdownManager({ extensions: articleTextExtensions });
  const text = (value: string, ...marks: { type: string; attrs?: Record<string, string> }[]) => ({ type: "text", text: value, marks });
  const red = { type: "textColor", attrs: { color: "do" } };
  const yellow = { type: "textHighlight", attrs: { color: "vang" } };
  const cell = (...content: object[]) => ({ type: "tableCell", content: [{ type: "paragraph", content }] });
  const markdown = manager.serialize({
    type: "doc",
    content: [
      { type: "paragraph", content: [text("a", { type: "bold" }), text("b", { type: "bold" }, red), text("c", red, yellow), text(" Q&A [1] <x> a*b", { type: "underline" }), { type: "hardBreak" }, text("dòng hai")] },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [text("ý"), { type: "hardBreak" }, text("tiếp")] }] }] },
      { type: "horizontalRule" },
      { type: "table", content: [{ type: "tableRow", content: [cell(text("Tiêu chí")), cell(text("Sáng"))] }, { type: "tableRow", content: [cell(text("A|B", red)), cell(text("1"), { type: "hardBreak" }, text("2"))] }, { type: "tableRow", content: [cell(), cell()] }] },
    ],
  });
  assert.equal(manager.serialize(manager.parse(markdown)), markdown);

  const flat = (nodes: InlineNode[]): string => nodes.map((node) => (node.type === "text" ? node.text : node.type === "break" ? "/" : node.type === "style" ? `{${node.tag}:${flat(node.children)}}` : flat(node.children))).join("");
  const blocks = parseMarkdown(markdown);
  assert.deepEqual(blocks.map((block) => block.type), ["paragraph", "list", "divider", "table"]);
  assert.equal(flat((blocks[0] as { children: InlineNode[] }).children), "a{c-do:b}{c-do:{n-vang:c}} {u:Q&A [1] <x> a*b}/dòng hai");
  assert.equal(flat((blocks[1] as { items: InlineNode[][] }).items[0]), "ý/tiếp");
  const table = blocks[3] as { head: InlineNode[][]; rows: InlineNode[][][] };
  assert.deepEqual(table.head.map(flat), ["Tiêu chí", "Sáng"]);
  assert.deepEqual(table.rows.map((row) => row.map(flat)), [["{c-do:A|B}", "1/2"]]);
});

test("thẻ người viết tự gõ chỉ là chữ, không thành định dạng hay mã", () => {
  assert.deepEqual(parseInline("&lt;c-do&gt;x&lt;/c-do&gt; <script>y</script>"), [{ type: "text", text: "<c-do>x</c-do> <script>y</script>" }]);
});
