import type { Metadata } from "next";
import { PublicSiteFrame } from "@/components/public/public-site-frame";
import { buildOpenGraph } from "@/lib/seo";

const title = "Chuyên khoa và dịch vụ khám theo nhu cầu";
const description = "Danh sách chuyên khoa, thông tin dịch vụ khám và đặt lịch theo chuyên khoa.";

export const metadata: Metadata = buildOpenGraph({
  title,
  description,
  path: "/chuyen-khoa",
  keywords: ["chuyên khoa", "đặt lịch theo chuyên khoa", "khám chuyên khoa"],
});

export default function DepartmentsLayout({ children }: { children: React.ReactNode }) {
  return <PublicSiteFrame>{children}</PublicSiteFrame>;
}
