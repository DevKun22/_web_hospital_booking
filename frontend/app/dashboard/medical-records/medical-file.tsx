"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { DsButton, DsDialog, DsLoading, DsNotice } from "@/components/ds";
import { SmartImage } from "@/components/ui/smart-image";
import { apiUrl, fetchMedicalFile, uploadMedicalFile } from "@/lib/api";
import { fileSizeText, isImageFile, medicalFileProblem } from "@/lib/medical-file";
import { FileDrop } from "./file-drop";

// Tệp kết quả khám: chọn, xem ngay trong trang, tải lên lại khi lỗi. Dùng chung cho tệp của hồ sơ và của từng xét nghiệm.
// Nội dung tệp giữ trong bộ nhớ theo địa chỉ tệp, nên tệp vừa tải lên hoặc vừa xem thì mở lại không phải tải.

/** `path` rỗng là tệp chưa lưu vào hồ sơ, chỉ có trong bộ nhớ trang. */
export type MedicalFileRef = { url: string; path: string; title: string };

const fileKey = (url: string) => ["dashboard", "medical-file", url];

function useMedicalFile(url: string, path: string, enabled: boolean) {
  return useQuery<Blob>({ queryKey: fileKey(url), queryFn: () => fetchMedicalFile(path), enabled, staleTime: Infinity, gcTime: 5 * 60_000, refetchOnWindowFocus: false });
}

/** Hiện nội dung tệp; địa chỉ tạm của trình duyệt được thu hồi khi thôi hiện. */
function BlobView({ blob, title, thumb = false }: { blob: Blob; title: string; thumb?: boolean }) {
  const attach = useCallback(
    (element: HTMLImageElement | HTMLIFrameElement | null) => {
      if (!element) return;
      const url = URL.createObjectURL(blob);
      element.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [blob],
  );
  if (isImageFile(blob)) {
    return (
      <SmartImage ref={attach} src={undefined} alt={title} style={thumb ? { width: 48, height: 48, objectFit: "cover", borderRadius: 6 } : { display: "block", maxWidth: "100%", maxHeight: "72vh", margin: "0 auto", objectFit: "contain" }} />
    );
  }
  return thumb ? <FileText aria-hidden="true" size={28} /> : <iframe ref={attach} title={title} style={{ width: "100%", height: "72vh", border: 0 }} />;
}

/** Xem tệp ngay trong trang khám, không rời khỏi hồ sơ đang mở. */
export function MedicalFileViewer({ file, onClose }: { file: MedicalFileRef; onClose: () => void }) {
  const query = useMedicalFile(file.url, file.path, true);
  return (
    <DsDialog
      open
      size="wide"
      title={file.title}
      onOpenChange={(open) => (open ? undefined : onClose())}
      footer={
        <>
          {file.path ? (
            <a href={apiUrl(file.path)} target="_blank" rel="noopener" className="ds-link">
              Mở ở tab mới
            </a>
          ) : null}
          <DsButton onClick={onClose}>Đóng</DsButton>
        </>
      }
    >
      {query.data ? <BlobView blob={query.data} title={file.title} /> : null}
      {query.isLoading ? <DsLoading /> : null}
      {query.error ? (
        <DsNotice tone="bad">
          {query.error instanceof Error ? query.error.message : "Không tải được tệp"}{" "}
          <DsButton onClick={() => void query.refetch()}>Thử lại</DsButton>
        </DsNotice>
      ) : null}
    </DsDialog>
  );
}

/**
 * Ô tệp đính kèm. `url` là tệp đang chọn, `savedUrl` là tệp đã lưu trên máy chủ. Chọn tệp thì hiện ngay và tải lên luôn;
 * tải lỗi thì tệp vẫn còn đó để thử lại.
 */
export function MedicalFileField({
  inputId,
  url,
  savedUrl,
  path,
  title,
  canEdit,
  pendingHint,
  onChange,
  onBusyChange,
}: {
  inputId: string;
  url: string;
  savedUrl: string | null;
  path: string;
  title: string;
  canEdit: boolean;
  pendingHint: string;
  onChange: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const cached = useMedicalFile(url, path, false).data;
  const [picked, setPicked] = useState<{ file: File; error: string } | null>(null);
  const [problem, setProblem] = useState("");
  const [viewing, setViewing] = useState(false);
  // Đóng biểu mẫu giữa lúc tải thì bỏ kết quả, không gắn tệp vào biểu mẫu mở sau đó.
  const attempt = useRef(0);
  useEffect(() => () => void (attempt.current += 1), []);

  const upload = async (file: File) => {
    const turn = (attempt.current += 1);
    setPicked({ file, error: "" });
    onBusyChange(true);
    try {
      const asset = await uploadMedicalFile(file);
      queryClient.setQueryData(fileKey(asset.url), file);
      if (turn !== attempt.current) return;
      onChange(asset.url);
      setPicked(null);
    } catch (error) {
      if (turn === attempt.current) setPicked({ file, error: error instanceof Error ? error.message : "Không tải được tệp lên" });
    } finally {
      if (turn === attempt.current) onBusyChange(false);
    }
  };
  const choose = (file: File | undefined) => {
    if (!file) return;
    const reason = medicalFileProblem(file);
    setProblem(reason);
    if (!reason) void upload(file);
  };

  const saved = Boolean(url) && url === savedUrl;
  const shown = picked?.file ?? cached;
  const uploading = Boolean(picked && !picked.error);
  const name = shown instanceof File ? shown.name : "Tệp đã đính kèm";
  const status = picked ? (picked.error ? picked.error : "Đang tải lên...") : saved ? "Đã lưu trong hồ sơ" : pendingHint;

  return (
    <>
      {picked || url ? (
        <div className="ds-file" style={{ flexWrap: "wrap" }}>
          {shown ? <BlobView blob={shown} title={name} thumb /> : <FileText aria-hidden="true" size={28} />}
          <div className="ds-file__text" style={{ flexBasis: 140 }} aria-live="polite">
            <strong style={{ overflowWrap: "anywhere" }}>{name}</strong>
            <small style={picked?.error ? { color: "var(--ds-bad)" } : undefined}>
              {shown ? `${fileSizeText(shown.size)} · ` : ""}
              {status}
            </small>
          </div>
          <span style={{ display: "flex", gap: 4 }}>
            {picked?.error ? <DsButton onClick={() => void upload(picked.file)}>Thử lại</DsButton> : null}
            {url && !picked ? (
              <DsButton variant="ghost" onClick={() => setViewing(true)}>
                Xem tệp
              </DsButton>
            ) : null}
            {canEdit && !uploading ? (
              <DsButton variant="ghost" onClick={() => (picked ? setPicked(null) : onChange(""))}>
                Gỡ
              </DsButton>
            ) : null}
          </span>
        </div>
      ) : null}
      {problem ? <DsNotice tone="bad">{problem}</DsNotice> : null}
      {canEdit && !uploading ? <FileDrop inputId={inputId} replacing={Boolean(picked || url)} onFile={choose} /> : null}
      {viewing && url ? <MedicalFileViewer file={{ url, path: saved ? path : "", title }} onClose={() => setViewing(false)} /> : null}
    </>
  );
}
