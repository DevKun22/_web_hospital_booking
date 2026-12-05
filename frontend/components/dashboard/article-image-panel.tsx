"use client";

import { useRef, useState } from "react";
import { DsButton, DsInput } from "@/components/ds";
import { SmartImage } from "@/components/ui/smart-image";
import { uploadImages } from "@/lib/api";

// Khung chèn hoặc sửa ảnh trong bài: tải ảnh lên kho, bắt buộc mô tả (trình đọc màn hình, công cụ tìm kiếm và chú thích dưới ảnh).
export function ArticleImagePanel({ current, onSubmit, onRemove, onClose }: {
  current: { src: string; alt: string } | null;
  onSubmit: (image: { src: string; alt: string }) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [src, setSrc] = useState(current?.src ?? "");
  const [alt, setAlt] = useState(current?.alt ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const ready = Boolean(src && alt.trim() && !uploading);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const [asset] = await uploadImages([file], "articles", "/uploads/article-images");
      if (!asset) throw new Error("Đã tải lên nhưng không nhận được thông tin ảnh");
      setSrc(asset.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được ảnh lên");
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    // Dấu ngoặc vuông làm hỏng cú pháp ảnh của Markdown.
    if (ready) onSubmit({ src, alt: alt.replace(/[\[\]\n]+/g, " ").trim() });
  };

  return (
    <div className="ds-editor-link" role="group" aria-label={current ? "Sửa ảnh" : "Chèn ảnh"}>
      {src ? <SmartImage src={src} alt="" style={{ maxHeight: 96, maxWidth: 160, borderRadius: 6 }} /> : null}
      {current ? null : (
        <>
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Tệp ảnh"
            hidden
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <DsButton loading={uploading} disabled={uploading} onClick={() => fileInput.current?.click()}>
            {src ? "Chọn ảnh khác" : "Chọn ảnh từ máy"}
          </DsButton>
        </>
      )}
      <DsInput
        aria-label="Mô tả ảnh"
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
      {error ? <span className="ds-editor-link__error" role="alert">{error}</span> : <span className="ds-hint">JPG, PNG hoặc WEBP. Mô tả hiện làm chú thích dưới ảnh.</span>}
    </div>
  );
}
