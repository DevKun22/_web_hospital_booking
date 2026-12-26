import { parseMarkdown, plainText } from "./markdown";

/** Phần chữ để đọc một bài viết: tiêu đề, các mục, đoạn văn, danh sách, trích dẫn. Bỏ ảnh, bảng và địa chỉ web vì đọc lên khó hiểu. */
export const articleSpeechText = (title: string, content: string) =>
  [
    title,
    ...parseMarkdown(content).flatMap((block) => {
      if (block.type === "heading" || block.type === "paragraph" || block.type === "quote") return [plainText(block.children)];
      return block.type === "list" ? block.items.map(plainText) : [];
    }),
  ]
    .map((part) => part.replace(/https?:\/\/\S+/g, "").trim())
    .filter(Boolean)
    .join("\n");
