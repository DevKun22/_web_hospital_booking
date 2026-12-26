import { isArticleImageSrc } from "./markdown";

// Quy tắc cho nội dung dán hoặc kéo thả vào bài viết. Ảnh trong bài luôn nằm ở kho ảnh của hệ thống:
// tệp ảnh thì chèn ngay vào chỗ con trỏ và tải lên ngầm, còn ảnh trỏ ra trang khác thì bỏ và báo cho người viết.

export const ARTICLE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const IMG = /<img\b[^>]*>/gi;
const isOwnImage = (tag: string) => isArticleImageSrc(/\ssrc="([^"]*)"/i.exec(tag)?.[1] ?? "");
const hasText = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->|<(style|script|title)\b[\s\S]*?<\/\1>|<[^>]+>|&nbsp;/gi, " ")
    .trim() !== "";

export const dropForeignImages = (html: string) => html.replace(IMG, (tag) => (isOwnImage(tag) ? tag : ""));

export type PastedContent<T> = { kind: "images"; files: T[] } | { kind: "default"; droppedImages: number };

/**
 * Chỉ có ảnh thì chèn ảnh. Có chữ thì dán chữ như thường, vì Word và một số trang gửi kèm cả ảnh chụp của đoạn chữ.
 * Ảnh sao chép từ chính bài viết đã nằm trong kho nên cũng dán như thường.
 */
export function readPastedContent<T extends { type: string }>(html: string, plain: string, files: readonly T[]): PastedContent<T> {
  const tags = html.match(IMG) ?? [];
  const images = files.filter((file) => file.type.startsWith("image/"));
  if (images.length && !plain.trim() && !hasText(html) && !tags.some(isOwnImage)) return { kind: "images", files: images };
  return { kind: "default", droppedImages: tags.filter((tag) => !isOwnImage(tag)).length };
}

/** Ảnh đang tải lên tạm trỏ vào bộ nhớ trình duyệt, chưa được lưu cùng bài. */
export const isUploadingImage = (src: string) => src.startsWith("blob:");

/** Dấu ngoặc vuông làm hỏng cú pháp ảnh của Markdown. */
export const imageAltText = (text: string) => text.replace(/[\[\]\s]+/g, " ").trim();

/** Tình trạng ảnh trong bài đang soạn: còn ảnh tải dở thì chưa lưu được, còn ảnh thiếu mô tả thì chưa duyệt và xuất bản được. */
export const articleImageState = (markdown: string) => ({
  uploading: /!\[[^\]]*\]\(blob:/.test(markdown),
  missingAlt: (markdown.match(/!\[\s*\]\(/g) ?? []).length,
});
