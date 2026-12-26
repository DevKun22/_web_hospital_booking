"use client";

import Image from "@tiptap/extension-image";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { SmartImage } from "@/components/ui/smart-image";
import { imageAltText, isUploadingImage } from "@/lib/article-paste";

// Ảnh trong bài: nằm đúng chỗ đã dán, mô tả gõ ngay bên dưới. Mô tả dùng cho trình đọc màn hình, công cụ tìm kiếm và chú thích dưới ảnh.
function ArticleImageView({ node, editor, updateAttributes, deleteNode }: NodeViewProps) {
  const src = node.attrs.src as string;
  const alt = (node.attrs.alt as string | null) ?? "";
  // Khi đang gõ thì giữ nguyên chữ người viết; ngoài lúc đó lấy theo bài để khớp với hoàn tác.
  const [draft, setDraft] = useState<string | null>(null);
  const uploading = isUploadingImage(src);

  return (
    <NodeViewWrapper as="figure" className="ds-prose-image">
      <div className="ds-prose-image__frame" data-drag-handle="">
        <SmartImage src={src} alt={alt} loading="eager" data-uploading={uploading || undefined} />
        {uploading ? <span className="ds-prose-image__status" role="status">Đang tải ảnh lên…</span> : null}
        {editor.isEditable ? (
          <button type="button" className="ds-prose-image__remove" aria-label="Gỡ ảnh" title="Gỡ ảnh" onClick={deleteNode}>
            <Trash2 aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <input
        aria-label="Mô tả ảnh"
        value={draft ?? alt}
        maxLength={160}
        readOnly={!editor.isEditable}
        data-empty={!alt || undefined}
        placeholder="Mô tả ảnh: ảnh cho thấy điều gì"
        onFocus={() => setDraft(alt)}
        onBlur={() => setDraft(null)}
        onChange={(event) => {
          setDraft(event.target.value);
          updateAttributes({ alt: imageAltText(event.target.value) });
        }}
        onKeyDown={(event) => {
          // Enter: viết tiếp ngay dưới ảnh.
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.blur();
          editor.commands.focus();
        }}
      />
    </NodeViewWrapper>
  );
}

export const ArticleImage = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ArticleImageView);
  },
}).configure({ inline: false, allowBase64: false });
