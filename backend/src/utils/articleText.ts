import { stripArticleImages } from "./articleImages.js";

// Bài viết lưu theo Markdown có thêm bảng, màu chữ `<c-…>`, tô nền `<n-…>`, gạch chân `<u>` (xem lib/article-marks.ts của web).
// Kun chỉ đọc chữ: bỏ phần trình bày, và viết mỗi hàng của bảng thành một câu kèm tên cột để không mất nghĩa.

/** Cùng cách xử lý với tiêu đề mục ở web, để neo của hai nơi luôn khớp. */
export const plainArticleMarks = (text: string) =>
  text
    .replace(/<\/?(?:u|[cn]-[a-z]+)>/g, "")
    .replace(/<br>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\\([\\`*_[\]~|])/g, "$1");

const TABLE_RULE = /^\|?(?:\s*:?-{3,}:?\s*\|)+(?:\s*:?-{3,}:?\s*)?$/;
const splitCells = (line: string) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/<br>/g, ", ").trim());

const rowSentence = (head: string[], [first = "", ...cells]: string[]) => {
  const facts = cells.flatMap((cell, index) => (cell ? [head[index + 1] ? `${head[index + 1]}: ${cell}` : cell] : []));
  return `- ${[first, facts.join("; ")].filter(Boolean).join(" - ")}`;
};

/** Nội dung bài dành cho Kun: không ảnh, không ký hiệu trình bày; vẫn còn tiêu đề mục, danh sách, in đậm của Markdown. */
export const articleTextForKun = (content: string) => {
  const lines = stripArticleImages(content).replace(/\r\n/g, "\n").split("\n");
  const result: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].trim().startsWith("|") && TABLE_RULE.test(lines[index + 1]?.trim() ?? "")) {
      const head = splitCells(lines[index]);
      for (index += 2; lines[index]?.trim().startsWith("|"); index += 1) {
        const cells = splitCells(lines[index]);
        if (cells.some(Boolean)) result.push(rowSentence(head, cells));
      }
      index -= 1;
    } else if (!/^\s*-{3,}\s*$/.test(lines[index])) result.push(lines[index]);
  }
  return result.map((line) => plainArticleMarks(line).replace(/ {2,}/g, " ")).join("\n");
};
