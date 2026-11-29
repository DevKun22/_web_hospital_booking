"use client";

import { useEffect } from "react";
import { StatusPage } from "@/components/public/status-page";

// Lỗi không lường trước ở một trang: cho thử lại hoặc về trang chủ, không lộ chi tiết kỹ thuật.
export default function RootError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatusPage
      code="Lỗi"
      title="Trang gặp sự cố"
      description="Có lỗi xảy ra khi tải trang. Bạn thử tải lại, nếu vẫn lỗi hãy quay về trang chủ."
      actions={[
        { label: "Thử lại", onClick: () => unstable_retry(), primary: true },
        { label: "Về trang chủ", href: "/" },
      ]}
    />
  );
}
