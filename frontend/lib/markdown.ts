// Bộ đọc Markdown tối giản cho bài viết kiến thức sức khỏe: chỉ phần cần cho bài viết (tiêu đề mục, đoạn văn, danh sách,
// trích dẫn, bảng, đường kẻ, ảnh, in đậm, in nghiêng, gạch chân, màu chữ, tô nền, liên kết). Trả về cấu trúc dữ liệu thay vì HTML nên không có đường nào chèn mã vào trang:
// liên kết chỉ nhận http, https hoặc đường dẫn nội bộ.

import { createSlug } from "./slug";

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "break" }
  /** Gạch chân (`u`), màu chữ (`c-…`) hoặc tô nền (`n-…`); danh sách màu ở article-marks.ts. */
  | { type: "style"; tag: string; children: InlineNode[] }
  | { type: "link"; href: string; children: InlineNode[] };

export type Block =
  | { type: "heading"; level: 2 | 3; id: string; children: InlineNode[]; text: string }
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] }
  | { type: "quote"; children: InlineNode[] }
  | { type: "divider" }
  /** Hàng đầu là hàng tiêu đề; mọi hàng có cùng số ô. */
  | { type: "table"; head: InlineNode[][]; rows: InlineNode[][][] }
  | { type: "image"; src: string; alt: string };

/** Cùng cách tạo neo với backend (createSlug) để liên kết nguồn của chatbot trỏ đúng mục. */
export const slugifyHeading = createSlug;

const isSafeHref = (href: string) => /^(https?:\/\/|\/(?!\/)|#)/i.test(href.trim());

/** Chỉ hiển thị ảnh nằm trong kho ảnh của hệ thống: nội dung không được kéo ảnh từ nơi lạ (theo dõi người đọc, ảnh đổi nội dung). */
export const isArticleImageSrc = (src: string) => /^https:\/\/res\.cloudinary\.com\//i.test(src);

const IMAGE_LINE = /^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)$/;
// Ảnh lẫn trong dòng chữ không được dựng thành ảnh: chỉ giữ phần mô tả.
const withoutInlineImages = (text: string) => text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");

/** Trình soạn thêm dấu `\` trước ký tự trùng ký hiệu Markdown và mã hóa &, <, > trong chữ người viết gõ. */
const decodeText = (text: string) => text.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const INLINE =
  /\\([\\`*_[\]~|])|(<br>)|<(u|[cn]-[a-z]+)>(.+?)<\/\3>|\*\*(.+?)\*\*|(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])|\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)/;

export const parseInline = (text: string): InlineNode[] => {
  const nodes: InlineNode[] = [];
  const addText = (value: string) => {
    if (value) nodes.push({ type: "text", text: value });
  };
  let rest = withoutInlineImages(text);
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      addText(decodeText(rest));
      break;
    }
    const [, escaped, br, tag, styled, bold, italic, label, href] = match as (string | undefined)[];
    addText(decodeText(rest.slice(0, match.index)));
    if (escaped) addText(escaped);
    else if (br) nodes.push({ type: "break" });
    else if (tag && styled) nodes.push({ type: "style", tag, children: parseInline(styled) });
    else if (bold) nodes.push({ type: "bold", children: parseInline(bold) });
    else if (italic) nodes.push({ type: "italic", children: parseInline(italic) });
    else if (label && href && isSafeHref(href)) nodes.push({ type: "link", href, children: parseInline(label) });
    else if (label) addText(decodeText(label));
    rest = rest.slice(match.index + match[0].length);
  }
  return nodes;
};

export const plainText = (nodes: InlineNode[]): string =>
  nodes.map((node) => (node.type === "text" ? node.text : node.type === "break" ? " " : plainText(node.children))).join("");

// Xuống dòng trong đoạn được lưu là hai dấu cách ở cuối dòng: đổi về `<br>` để cả đoạn nằm trên một dòng.
const SOFT_BREAK = / {2,}\n[ \t]*(?:> ?)?(?=\S)(?![-*+]\s|\d+[.)]\s|#{2,3}\s|\||!\[|-{3,}\s*(?:\n|$))/g;
const TABLE_RULE = /^\|?(?:\s*:?-{3,}:?\s*\|)+(?:\s*:?-{3,}:?\s*)?$/;
const splitCells = (line: string) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());

export const parseMarkdown = (source: string): Block[] => {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n/g, "\n").replace(SOFT_BREAK, "<br>").split("\n");
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  // Cùng quy ước với articleDocs ở backend: giữ neo thường, cấp hậu tố khi trùng bất kỳ ID nào đã dùng.
  const usedIds = new Set(["bai-viet", "noi-dung-bai-viet", "related-title"]);

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: "paragraph", children: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    list = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trimEnd();
    const heading = line.match(/^(#{2,3})\s+(.+?)\s*#*$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const quote = line.match(/^>\s?(.*)$/);

    const image = line.trim().match(IMAGE_LINE);

    if (!line.trim() || line.trim() === "&nbsp;") {
      flushParagraph();
      flushList();
    } else if (line.trim().startsWith("|") && TABLE_RULE.test(lines[index + 1]?.trim() ?? "")) {
      flushParagraph();
      flushList();
      const table = [splitCells(line)];
      for (index += 2; lines[index]?.trim().startsWith("|"); index += 1) table.push(splitCells(lines[index]));
      index -= 1;
      const width = Math.max(...table.map((row) => row.length));
      // Hàng người viết để trống thì không hiện.
      const [head, ...rows] = table.filter((row, line) => line === 0 || row.some(Boolean)).map((row) => Array.from({ length: width }, (_, cell) => parseInline(row[cell] ?? "")));
      blocks.push({ type: "table", head, rows });
    } else if (/^-{3,}$/.test(line.trim())) {
      flushParagraph();
      flushList();
      blocks.push({ type: "divider" });
    } else if (image) {
      flushParagraph();
      flushList();
      if (isArticleImageSrc(image[2])) blocks.push({ type: "image", src: image[2], alt: image[1].trim() });
    } else if (heading) {
      flushParagraph();
      flushList();
      const children = parseInline(heading[2]);
      const text = plainText(children);
      const base = slugifyHeading(decodeText(heading[2].replace(/<\/?(?:u|[cn]-[a-z]+)>/g, "").replace(/<br>/g, " ")).replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "")) || "muc";
      let id = base;
      for (let suffix = 2; usedIds.has(id); suffix++) id = `${base}-${suffix}`;
      usedIds.add(id);
      blocks.push({ type: "heading", level: heading[1].length === 2 ? 2 : 3, id, children, text });
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flushList();
      list = list ?? { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
    } else if (quote) {
      flushParagraph();
      flushList();
      blocks.push({ type: "quote", children: parseInline(quote[1]) });
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return blocks;
};

/** Mục lục từ các tiêu đề cấp 2. */
export const getOutline = (blocks: Block[]) =>
  blocks.flatMap((block) => (block.type === "heading" && block.level === 2 ? [{ id: block.id, text: block.text }] : []));

/** Thời gian đọc ước tính (khoảng 200 từ mỗi phút), tối thiểu 1 phút. */
export const estimateReadingMinutes = (source: string) => Math.max(1, Math.round(source.split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word)).length / 200));
