"use client";

import { StatusPage } from "@/components/public/status-page";

export default function DepartmentDetailError({ unstable_retry }: { unstable_retry: () => void }) {
  return <StatusPage code="Tạm gián đoạn" title="Chưa tải được thông tin chuyên khoa"
    description="Kết nối đang gặp sự cố. Bạn có thể thử lại hoặc quay về danh sách chuyên khoa."
    actions={[
      { label: "Thử lại", onClick: () => unstable_retry(), primary: true },
      { label: "Danh sách chuyên khoa", href: "/chuyen-khoa" },
    ]} />;
}
