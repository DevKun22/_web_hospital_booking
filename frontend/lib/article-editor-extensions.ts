import { Extension, Mark, type JSONContent } from "@tiptap/react";
import { renderTableToMarkdown, Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import { isHighlight, isTextColor } from "./article-marks";

/** Dấu có màu: lưu thành cặp thẻ `<tiền tố-màu>`; màu lạ thì bỏ qua để chữ vẫn còn. */
const colorMark = (name: string, prefix: "c" | "n", tag: "span" | "mark", valid: (id: string) => boolean) =>
  Mark.create({
    name,
    addAttributes() {
      return { color: { default: null, parseHTML: (element) => element.getAttribute(`data-${prefix}`), renderHTML: ({ color }) => ({ [`data-${prefix}`]: color, class: `bai-${prefix}-${color}` }) } };
    },
    parseHTML() {
      return [{ tag: `${tag}[data-${prefix}]`, getAttrs: (element) => (valid(element.getAttribute(`data-${prefix}`) ?? "") ? null : false) }];
    },
    renderHTML({ HTMLAttributes }) {
      return [tag, HTMLAttributes, 0];
    },
    markdownTokenName: name,
    markdownTokenizer: {
      name,
      level: "inline",
      start: (src) => src.indexOf(`<${prefix}-`),
      tokenize(src, _tokens, lexer) {
        const match = new RegExp(`^<${prefix}-([a-z]+)>([\\s\\S]+?)</${prefix}-\\1>`).exec(src);
        if (!match || !valid(match[1])) return undefined;
        return { type: name, raw: match[0], color: match[1], text: match[2], tokens: lexer.inlineTokens(match[2]) };
      },
    },
    parseMarkdown: (token, helpers) => helpers.applyMark(name, helpers.parseInline(token.tokens ?? []), { color: (token as { color?: string }).color }),
    renderMarkdown: (node, helpers) => `<${prefix}-${node.attrs?.color}>${helpers.renderChildren(node)}</${prefix}-${node.attrs?.color}>`,
  });

export const TextColor = colorMark("textColor", "c", "span", isTextColor);
export const TextHighlight = colorMark("textHighlight", "n", "mark", isHighlight);

/** Xuống dòng trong ô bảng được lưu là `<br>` vì mỗi hàng của bảng phải nằm trên một dòng. */
const CellLineBreak = Extension.create({
  name: "cellLineBreak",
  markdownTokenName: "cellLineBreak",
  markdownTokenizer: {
    name: "cellLineBreak",
    level: "inline",
    start: (src) => src.indexOf("<br>"),
    tokenize: (src) => (src.startsWith("<br>") ? { type: "cellLineBreak", raw: "<br>" } : undefined),
  },
  parseMarkdown: () => ({ type: "hardBreak" }),
});

/** Hàng đầu luôn là hàng tiêu đề, kể cả bảng chép từ trang khác không đánh dấu; ô chỉ chứa chữ. */
const ArticleTable = Table.extend({
  renderMarkdown: (node, helpers) => {
    const [head, ...rows] = node.content ?? [];
    const asHeader = (row: JSONContent): JSONContent => ({ ...row, content: row.content?.map((cell) => ({ ...cell, type: "tableHeader" })) });
    return renderTableToMarkdown(head ? { ...node, content: [asHeader(head), ...rows] } : node, helpers);
  },
}).configure({ resizable: false, renderWrapper: true });

/** Các định dạng chữ của bài viết; chỉ gồm những gì trang công khai, app và Kun đều hiểu. */
export const articleTextExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    codeBlock: false,
    code: false,
    strike: false,
    link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow" } },
  }),
  TextColor,
  TextHighlight,
  CellLineBreak,
  ArticleTable,
  TableRow,
  TableHeader.extend({ content: "paragraph+" }),
  TableCell.extend({ content: "paragraph+" }),
];
