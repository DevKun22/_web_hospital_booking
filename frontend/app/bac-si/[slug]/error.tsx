"use client";

import { DetailLoadError } from "@/components/public/detail-load-error";

export default function Error({ retry }: { retry: () => void }) {
  return <DetailLoadError retry={retry} title="Chưa tải được thông tin bác sĩ" listHref="/bac-si" listLabel="Danh sách bác sĩ" />;
}
