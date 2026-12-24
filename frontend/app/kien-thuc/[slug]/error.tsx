"use client";

import { DetailLoadError } from "@/components/public/detail-load-error";

export default function Error({ retry }: { retry: () => void }) {
  return <DetailLoadError retry={retry} title="Chưa tải được bài viết" listHref="/kien-thuc" listLabel="Danh sách bài viết" />;
}
