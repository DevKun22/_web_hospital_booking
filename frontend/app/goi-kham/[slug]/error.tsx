"use client";

import { DetailLoadError } from "@/components/public/detail-load-error";

export default function Error({ unstable_retry }: { unstable_retry: () => void }) {
  return <DetailLoadError retry={unstable_retry} title="Chưa tải được thông tin gói khám" listHref="/goi-kham" listLabel="Danh sách gói khám" />;
}
