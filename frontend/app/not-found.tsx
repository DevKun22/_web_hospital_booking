import type { Metadata } from "next";
import { StatusPage } from "@/components/public/status-page";

export const metadata: Metadata = { title: "Không tìm thấy trang", robots: { index: false } };

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Không tìm thấy trang"
      description="Đường dẫn có thể đã đổi hoặc không còn. Bạn có thể về trang chủ hoặc tìm điều cần biết."
      actions={[
        { label: "Về trang chủ", href: "/", primary: true },
        { label: "Tìm kiếm", href: "/tim-kiem" },
        { label: "Đặt lịch khám", href: "/dat-lich" },
      ]}
    />
  );
}
