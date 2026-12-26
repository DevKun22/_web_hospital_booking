"use client";

import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { Baseline, Bold, Heading2, Heading3, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Quote, Redo2, Table as TableIcon, Underline, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DsButton, DsInput, DsNotice } from "@/components/ds";
import { ArticleImage } from "@/components/dashboard/article-image-node";
import { uploadImages } from "@/lib/api";
import { articleTextExtensions } from "@/lib/article-editor-extensions";
import { HIGHLIGHTS, TEXT_COLORS } from "@/lib/article-marks";
import { ARTICLE_IMAGE_TYPES, dropForeignImages, readPastedContent } from "@/lib/article-paste";

// Trình soạn bài kiểu "gõ là thấy" (TipTap, thư viện soạn thảo phổ biến cho React, xây trên ProseMirror) nhưng LƯU Ở DẠNG MARKDOWN:
// bài cũ, trang công khai và kho tri thức của chatbot (cắt theo tiêu đề mục) đều đọc Markdown nên không phải đổi gì ở phía sau.
// Các định dạng được bật nằm ở lib/article-editor-extensions.ts, chỉ gồm phần trang công khai hiểu.
const isSafeHref = (href: string) => /^(https?:\/\/|\/(?!\/)|#)/i.test(href.trim());

type Palette = "textColor" | "textHighlight";
type ToolbarButton = { label: string; icon: React.ReactNode; active: boolean; disabled?: boolean; run: () => void };

function Toolbar({ editor, onLink, onImage, onPalette }: { editor: Editor; onLink: () => void; onImage: () => void; onPalette: (palette: Palette) => void }) {
  const chain = () => editor.chain().focus();
  const buttons: (ToolbarButton | "sep")[] = [
    { label: "Mục lớn", icon: <Heading2 aria-hidden="true" />, active: editor.isActive("heading", { level: 2 }), run: () => chain().toggleHeading({ level: 2 }).run() },
    { label: "Mục nhỏ", icon: <Heading3 aria-hidden="true" />, active: editor.isActive("heading", { level: 3 }), run: () => chain().toggleHeading({ level: 3 }).run() },
    "sep",
    { label: "In đậm (Ctrl+B)", icon: <Bold aria-hidden="true" />, active: editor.isActive("bold"), run: () => chain().toggleBold().run() },
    { label: "In nghiêng (Ctrl+I)", icon: <Italic aria-hidden="true" />, active: editor.isActive("italic"), run: () => chain().toggleItalic().run() },
    { label: "Gạch chân (Ctrl+U)", icon: <Underline aria-hidden="true" />, active: editor.isActive("underline"), run: () => chain().toggleUnderline().run() },
    { label: "Màu chữ", icon: <Baseline aria-hidden="true" />, active: editor.isActive("textColor"), run: () => onPalette("textColor") },
    { label: "Tô nền", icon: <Highlighter aria-hidden="true" />, active: editor.isActive("textHighlight"), run: () => onPalette("textHighlight") },
    "sep",
    { label: "Liên kết", icon: <Link2 aria-hidden="true" />, active: editor.isActive("link"), run: onLink },
    { label: "Chèn ảnh", icon: <ImagePlus aria-hidden="true" />, active: editor.isActive("image"), run: onImage },
    { label: "Bảng", icon: <TableIcon aria-hidden="true" />, active: editor.isActive("table"), disabled: editor.isActive("table"), run: () => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    "sep",
    { label: "Danh sách gạch đầu dòng", icon: <List aria-hidden="true" />, active: editor.isActive("bulletList"), run: () => chain().toggleBulletList().run() },
    { label: "Danh sách đánh số", icon: <ListOrdered aria-hidden="true" />, active: editor.isActive("orderedList"), run: () => chain().toggleOrderedList().run() },
    { label: "Trích dẫn, lưu ý", icon: <Quote aria-hidden="true" />, active: editor.isActive("blockquote"), run: () => chain().toggleBlockquote().run() },
    { label: "Đường kẻ ngang", icon: <Minus aria-hidden="true" />, active: false, disabled: editor.isActive("table"), run: () => chain().setHorizontalRule().run() },
    "sep",
    { label: "Hoàn tác (Ctrl+Z)", icon: <Undo2 aria-hidden="true" />, active: false, disabled: !editor.can().undo(), run: () => chain().undo().run() },
    { label: "Làm lại (Ctrl+Y)", icon: <Redo2 aria-hidden="true" />, active: false, disabled: !editor.can().redo(), run: () => chain().redo().run() },
  ];

  return (
    <div className="ds-editor-toolbar" role="toolbar" aria-label="Định dạng bài viết">
      {buttons.map((button, index) =>
        button === "sep" ? (
          <span key={`sep-${index}`} className="ds-editor-toolbar__sep" aria-hidden="true" />
        ) : (
          <button
            key={button.label}
            type="button"
            className="ds-editor-toolbar__btn"
            aria-label={button.label}
            title={button.label}
            aria-pressed={button.active}
            disabled={button.disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={button.run}
          >
            {button.icon}
          </button>
        ),
      )}
    </div>
  );
}

/** Hàng nút phụ ngay dưới thanh định dạng; bấm nút không làm mất phần chữ đang chọn. */
function SubToolbar({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="ds-editor-link" role="group" aria-label={label} onMouseDown={(event) => event.preventDefault()}>{children}</div>;
}

function PaletteBar({ editor, palette, onClose }: { editor: Editor; palette: Palette; onClose: () => void }) {
  const isText = palette === "textColor";
  const apply = (color: string | null) => {
    if (color) editor.chain().focus().setMark(palette, { color }).run();
    else editor.chain().focus().extendMarkRange(palette).unsetMark(palette).run();
    onClose();
  };
  return (
    <SubToolbar label={isText ? "Chọn màu chữ" : "Chọn màu nền"}>
      {(isText ? TEXT_COLORS : HIGHLIGHTS).map(({ id, label }) => (
        <button key={id} type="button" className="ds-swatch" aria-pressed={editor.isActive(palette, { color: id })} onClick={() => apply(id)}>
          {isText ? <span className={`bai-c-${id}`} style={{ fontWeight: 600 }}>{label}</span> : <mark className={`bai-n-${id}`}>{label}</mark>}
        </button>
      ))}
      <button type="button" className="ds-swatch" onClick={() => apply(null)}>{isText ? "Bỏ màu" : "Bỏ nền"}</button>
    </SubToolbar>
  );
}

function TableBar({ editor }: { editor: Editor }) {
  const chain = () => editor.chain().focus();
  const actions = [
    { label: "+ Hàng", run: () => chain().addRowAfter().run() },
    { label: "+ Cột", run: () => chain().addColumnAfter().run() },
    { label: "Xóa hàng", run: () => chain().deleteRow().run() },
    { label: "Xóa cột", run: () => chain().deleteColumn().run() },
    { label: "Xóa bảng", run: () => chain().deleteTable().run() },
  ];
  return (
    <SubToolbar label="Sửa bảng">
      {actions.map(({ label, run }) => <button key={label} type="button" className="ds-swatch" onClick={run}>{label}</button>)}
      <span className="ds-hint">Phím Tab sang ô kế tiếp.</span>
    </SubToolbar>
  );
}

export function ArticleEditor({
  initialMarkdown,
  disabled,
  onReady,
  onChange,
}: {
  /** Nội dung Markdown khi mở; muốn nạp bài khác thì gắn `key` khác cho component. */
  initialMarkdown: string;
  disabled?: boolean;
  /** Gọi một lần khi trình soạn sẵn sàng, kèm Markdown đã chuẩn hóa: dùng làm mốc để biết bài có thay đổi hay chưa. */
  onReady: (normalizedMarkdown: string) => void;
  onChange: (markdown: string) => void;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [palette, setPalette] = useState<Palette | null>(null);
  const [pasteNote, setPasteNote] = useState("");
  const editorRef = useRef<Editor | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  // Ảnh đã tải xong: địa chỉ tạm trong máy -> địa chỉ trong kho. Giữ lại để hoàn tác rồi làm lại vẫn ra ảnh đã tải.
  const uploaded = useRef(new Map<string, string>());

  /** Đổi địa chỉ tạm sang địa chỉ trong kho; ảnh tải lỗi thì gỡ khỏi bài. Không tính là một bước hoàn tác. */
  const settleImages = (target: Editor, failed?: string) => {
    const tr = target.state.tr;
    target.state.doc.descendants((node, pos) => {
      if (node.type.name !== "image") return;
      const url = uploaded.current.get(node.attrs.src as string);
      if (url) tr.setNodeAttribute(tr.mapping.map(pos), "src", url);
      else if (node.attrs.src === failed) tr.delete(tr.mapping.map(pos), tr.mapping.map(pos + node.nodeSize));
    });
    if (tr.docChanged) target.view.dispatch(tr.setMeta("addToHistory", false));
  };

  /** Chèn ảnh ngay tại chỗ con trỏ (hoặc chỗ thả) rồi tải lên ngầm; người viết không phải đợi. */
  const insertImages = (files: File[], dropAt?: number) => {
    const target = editorRef.current;
    if (!target) return;
    const accepted = files.filter((file) => ARTICLE_IMAGE_TYPES.includes(file.type));
    setPasteNote(accepted.length < files.length ? "Chỉ nhận ảnh JPG, PNG hoặc WEBP." : "");
    if (!accepted.length) return;
    const images = accepted.map((file) => ({ file, local: URL.createObjectURL(file) }));
    const { selection } = target.state;
    // Đang chọn một ảnh thì chèn ngay sau ảnh đó, không ghi đè lên nó. Ô bảng chỉ chứa chữ nên ảnh nằm ngay dưới bảng.
    const position = target.state.doc.resolve(dropAt ?? selection.from);
    const tableDepth = Array.from({ length: position.depth }, (_, depth) => depth + 1).find((depth) => position.node(depth).type.name === "table");
    const at = tableDepth ? position.after(tableDepth) : (dropAt ?? (selection instanceof NodeSelection ? selection.to : { from: selection.from, to: selection.to }));
    target.chain().focus().insertContentAt(at, images.map(({ local }) => ({ type: "image", attrs: { src: local, alt: "" } }))).run();
    for (const { file, local } of images) {
      uploadImages([file], "articles", "/uploads/article-images")
        .then(([asset]) => {
          if (!asset) throw new Error("Đã tải lên nhưng không nhận được thông tin ảnh");
          uploaded.current.set(local, asset.url);
          if (!target.isDestroyed) settleImages(target);
        })
        .catch((cause: unknown) => {
          if (target.isDestroyed) return;
          settleImages(target, local);
          setPasteNote(`Không tải được ảnh lên nên đã gỡ khỏi bài: ${cause instanceof Error ? cause.message : "lỗi kết nối"}. Hãy chèn lại.`);
        })
        .finally(() => URL.revokeObjectURL(local));
    }
  };

  /** Nhận nội dung dán hoặc thả; trả về true khi đó là ảnh và đã chèn xong. */
  const takeImages = (data: DataTransfer | null, dropAt?: number) => {
    if (!data) return false;
    const content = readPastedContent(data.getData("text/html"), data.getData("text/plain"), Array.from(data.files));
    if (content.kind === "default") {
      setPasteNote(content.droppedImages ? `Đã dán phần chữ. Còn ${content.droppedImages} ảnh nằm ở trang khác: sao chép từng ảnh, đặt con trỏ vào chỗ cần ảnh rồi dán.` : "");
      return false;
    }
    insertImages(content.files, dropAt);
    return true;
  };

  const editor = useEditor({
    extensions: [
      ...articleTextExtensions,
      ArticleImage,
      Markdown,
    ],
    content: initialMarkdown,
    contentType: "markdown",
    editable: !disabled,
    immediatelyRender: false,
    // Thanh định dạng và hàng nút của bảng theo đúng chỗ con trỏ, kể cả khi chỉ di chuyển chứ chưa sửa chữ.
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: "ds-prose", "aria-label": "Nội dung bài viết", role: "textbox", "aria-multiline": "true" }, transformPastedHTML: dropForeignImages,
      handlePaste: (_view, event) => takeImages(event.clipboardData),
      handleDrop: (view, event, _slice, moved) => {
        if (moved || !takeImages(event.dataTransfer, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)) return false;
        event.preventDefault();
        return true;
      },
    },
    onCreate: ({ editor: created }) => {
      editorRef.current = created;
      onReady(created.getMarkdown());
    },
    onUpdate: ({ editor: updated }) => {
      settleImages(updated);
      onChange(updated.getMarkdown());
    },
  });

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [disabled, editor]);

  if (!editor) return <div className="ds-editor-shell ds-editor-shell--loading" aria-busy="true" />;

  const openLink = () => {
    setLinkValue((editor.getAttributes("link").href as string | undefined) ?? "");
    setPalette(null);
    setLinkOpen(true);
  };

  const applyLink = () => {
    const href = linkValue.trim();
    if (!href) editor.chain().focus().unsetLink().run();
    else if (isSafeHref(href)) editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    else return;
    setLinkOpen(false);
  };

  const invalidLink = linkValue.trim() !== "" && !isSafeHref(linkValue);

  return (
    <div className="ds-editor-shell">
      {disabled ? null : <Toolbar editor={editor} onLink={openLink} onImage={() => fileInput.current?.click()} onPalette={(next) => { setLinkOpen(false); setPalette((open) => (open === next ? null : next)); }} />}
      {palette && !disabled ? <PaletteBar editor={editor} palette={palette} onClose={() => setPalette(null)} /> : null}
      {editor.isActive("table") && !disabled ? <TableBar editor={editor} /> : null}
      <input
        ref={fileInput}
        type="file"
        accept={ARTICLE_IMAGE_TYPES.join(",")}
        aria-label="Tệp ảnh"
        multiple
        hidden
        onChange={(event) => {
          insertImages(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
      {linkOpen ? (
        <div className="ds-editor-link">
          <DsInput
            aria-label="Địa chỉ liên kết"
            autoFocus
            value={linkValue}
            placeholder="https://… hoặc /goi-kham"
            onChange={(event) => setLinkValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
          />
          <DsButton variant="primary" disabled={invalidLink} onClick={applyLink}>
            Áp dụng
          </DsButton>
          <DsButton onClick={() => setLinkOpen(false)}>Hủy</DsButton>
          {invalidLink ? <span className="ds-editor-link__error">Chỉ nhận địa chỉ bắt đầu bằng http, https hoặc dấu gạch chéo.</span> : <span className="ds-hint">Để trống rồi Áp dụng để gỡ liên kết.</span>}
        </div>
      ) : null}
      {pasteNote ? (
        <DsNotice tone="warn">
          <span role="status">{pasteNote}</span>
        </DsNotice>
      ) : null}
      <EditorContent editor={editor} className="ds-editor-content" />
    </div>
  );
}
