"use client";

import { StatusPage } from "@/components/public/status-page";

export function DetailLoadError({ retry, title, listHref, listLabel }: {
  retry: () => void;
  title: string;
  listHref: string;
  listLabel: string;
}) {
  return <StatusPage code="Tạm gián đoạn" title={title}
    description="Chưa kết nối được với dịch vụ. Bạn có thể thử lại hoặc về danh sách."
    actions={[
      { label: "Thử lại", onClick: retry, primary: true },
      { label: listLabel, href: listHref },
    ]} />;
}
