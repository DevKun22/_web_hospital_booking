"use client";

import { useEffect, useRef, useState } from "react";
import { DsButton, DsInput } from "@/components/ds";
import { SmartImage } from "@/components/ui/smart-image";
import { uploadImages } from "@/lib/api";
import { ARTICLE_IMAGE_TYPES } from "@/lib/article-paste";

// Khung chèn hoặc sửa ảnh trong bài: tải ảnh lên kho, bắt buộc mô tả (trình đọc màn hình, công cụ tìm kiếm và chú thích dưới ảnh).
export function ArticleImagePanel({ current, file, onSubmit, onRemove, onClose }: {
  current: { src: string; alt: string } | null;
  /** Ảnh vừa dán hoặc kéo thả vào bài: tải lên ngay khi mở khung. */
  file?: File;
  onSubmit: (image: { src: string; alt: string }) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [src, setSrc] = useState(current?.src ?? "");
  const [alt, setAlt] = useState(current?.alt ?? "");
  // Ảnh hiện ngay từ máy người viết, không phải đợi tải lên xong.
  const [local, setLocal] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const ready = Boolean(src && alt.trim() && !uploading);

  const upload = async (picked: File | undefined) => {
    if (!picked) return;
    if (!ARTICLE_IMAGE_TYPES.includes(picked.type)) {
      setError("Chỉ nhận ảnh JPG, PNG hoặc WEBP.");
      return;
    }
    setUploading(true);
    setError("");
    setSrc("");
    setLocal(URL.createObjectURL(picked));
    try {
      const [asset] = await uploadImages([picked], "articles", "/uploads/article-images");
      if (!asset) throw new Error("Đã tải lên nhưng không nhận được thông tin ảnh");
      setSrc(asset.url);
    } catch (cause) {
      setLocal("");
      setError(cause instanceof Error ? cause.message : "Không tải được ảnh lên");
    } finally {
      setUploading(false);
    }
  };

  // Mỗi ảnh dán chỉ tải lên một lần, dù React chạy lại effect.
  const started = useRef(false);
  useEffect(() => {
    if (!file || started.current) return;
    started.current = true;
    void upload(file);
  }, [file]);

  useEffect(() => () => { if (local) URL.revokeObjectURL(local); }, [local]);

  const submit = () => {
    // Dấu ngoặc vuông làm hỏng cú pháp ảnh của Markdown.
    if (ready) onSubmit({ src, alt: alt.replace(/[\[\]\n]+/g, " ").trim() });
  };

  return (
    <div className="ds-editor-link" role="group" aria-label={current ? "Sửa ảnh" : "Chèn ảnh"}>
      {local || src ? <SmartImage src={local || src} alt="" style={{ maxHeight: 96, maxWidth: 160, borderRadius: 6, opacity: uploading ? 0.6 : 1 }} /> : null}
      {current ? null : (
        <>
          <input
            ref={fileInput}
            type="file"
            accept={ARTICLE_IMAGE_TYPES.join(",")}
            aria-label="Tệp ảnh"
            hidden
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <DsButton loading={uploading} disabled={uploading} onClick={() => fileInput.current?.click()}>
            {local || src ? "Chọn ảnh khác" : "Chọn ảnh từ máy"}
          </DsButton>
        </>
      )}
      <DsInput
        aria-label="Mô tả ảnh"
        autoFocus={Boolean(file)}
        value={alt}
        maxLength={160}
        placeholder="Mô tả ảnh (bắt buộc): ảnh cho thấy điều gì"
        onChange={(event) => setAlt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
      />
      <DsButton variant="primary" disabled={!ready} onClick={submit}>
        {current ? "Cập nhật mô tả" : "Chèn vào bài"}
      </DsButton>
      {current ? <DsButton variant="ghost" onClick={onRemove}>Gỡ ảnh</DsButton> : null}
      <DsButton onClick={onClose}>Hủy</DsButton>
      {error ? <span className="ds-editor-link__error" role="alert">{error}</span> : <span className="ds-hint">{uploading ? "Đang tải ảnh lên. Bạn có thể ghi mô tả trong lúc chờ." : "Có thể dán ảnh (Ctrl+V) hoặc kéo tệp ảnh thả vào bài. JPG, PNG hoặc WEBP. Mô tả hiện làm chú thích dưới ảnh."}</span>}
    </div>
  );
}
