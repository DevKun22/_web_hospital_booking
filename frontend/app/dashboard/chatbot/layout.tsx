import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Trợ lý Kun",
  description: "Hội thoại cần xem, kho tri thức và cài đặt của trợ lý Kun.",
};

export default function DashboardChatbotLayout({ children }: { children: React.ReactNode }) {
  return children;
}
