// Ảnh trong nội dung bài viết viết theo Markdown `![mô tả](địa chỉ)`. Mô tả là bắt buộc (trình đọc màn hình, SEO, chú thích).
const IMAGE = /!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/g;

export type ArticleImage = { alt: string; url: string };

export const findArticleImages = (content: string): ArticleImage[] =>
  [...content.matchAll(IMAGE)].map((match) => ({ alt: match[1].trim(), url: match[2] }));

/** Bỏ hẳn ảnh khỏi nội dung trước khi đưa cho chatbot hoặc AI: chúng chỉ đọc chữ. */
export const stripArticleImages = (content: string) => content.replace(IMAGE, "");
