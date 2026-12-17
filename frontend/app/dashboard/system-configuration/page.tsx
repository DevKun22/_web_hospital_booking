import type { Metadata } from "next";
import { buildNoIndexMetadata } from "@/lib/seo";
import { SystemConfiguration } from "@/components/dashboard/system-configuration";

export const metadata: Metadata = buildNoIndexMetadata({
  title: "Cấu hình hệ thống",
  description: "Quản lý tham số đặt lịch, xác thực, truy cập và bộ nhớ đệm.",
});

export default function SystemConfigurationPage() {
  return <SystemConfiguration />;
}
