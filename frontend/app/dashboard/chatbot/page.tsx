"use client";

import { ChatbotConfigurationPanel } from "@/components/dashboard/chatbot-configuration-panel";
import { ChatbotKnowledgePanel } from "@/components/dashboard/chatbot-knowledge-panel";
import { KunConversations } from "@/components/dashboard/kun-conversations";
import { DsNotice, DsPageHeader, DsTabs } from "@/components/ds";
import { useAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { useTabParam } from "@/lib/use-tab-param";

// Trợ lý Kun: xem câu nào trả lời chưa ổn, Kun đang biết gì, và bật tắt cách Kun hoạt động.

const TAB_KEYS = ["conversations", "knowledge", "settings"] as const;
const tabs = [
  { id: "conversations", label: "Hội thoại" },
  { id: "knowledge", label: "Kho tri thức" },
  { id: "settings", label: "Cài đặt" },
];

export default function ChatbotPage() {
  const { user } = useAuth();
  const [tab, setTab] = useTabParam(TAB_KEYS, "conversations");
  const canEdit = can(user, "chatbot.config");

  if (!can(user, "chatbot.view")) {
    return (
      <>
        <DsPageHeader title="Trợ lý Kun" />
        <DsNotice tone="info">Tài khoản của bạn chưa được cấp quyền xem phần này.</DsNotice>
      </>
    );
  }

  return (
    <>
      <DsPageHeader title="Trợ lý Kun" description="Xem câu Kun trả lời chưa ổn, nội dung Kun đang biết và cách Kun hoạt động." />
      <div style={{ marginBottom: 16 }}>
        <DsTabs label="Các phần của trợ lý Kun" items={tabs} value={tab} onChange={(id) => setTab(id as (typeof TAB_KEYS)[number])} />
      </div>
      {tab === "conversations" ? <KunConversations /> : null}
      {tab === "knowledge" ? <ChatbotKnowledgePanel canSync={canEdit} /> : null}
      {tab === "settings" ? <ChatbotConfigurationPanel canEdit={canEdit} /> : null}
    </>
  );
}
