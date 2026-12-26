"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { FaqEditorDialog } from "@/components/dashboard/faq-editor-dialog";
import { DsButton, DsDataTable, DsInput, DsLoading, DsNotice, DsPane, DsPanel, DsStatusPill, DsTabs, DsToolbar, useToast, type DsColumn } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDashboardChatbotLogs, useDashboardChatbotSession } from "@/lib/dashboard-chatbot-query";
import { formatVietnamDateTime } from "@/lib/date";
import { refreshFAQs } from "@/lib/faq-refresh";
import { CAUSES, feedbackReasonLabel, KNOWLEDGE_SOURCES, RESOLUTION_LABEL, REVIEW_VIEWS } from "@/lib/kun-review";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import type { ChatbotLog, ChatbotParticipant, ChatbotReviewView } from "@/lib/types";
import { useDebouncedValue } from "@/lib/use-debounced-value";

// Các câu Kun đã trả lời, mở ra là nhóm cần xử lý. Chọn một câu thì thấy cả cuộc trò chuyện, nguyên nhân nghi ngờ và việc nên làm.

const personName = (user: ChatbotParticipant) => (user ? [user.fullName, user.phone].filter(Boolean).join(" · ") : "Khách vãng lai");

const statusOf = (log: ChatbotLog) =>
  log.resolution ? <DsStatusPill tone={log.resolution === "RULE" ? "warn" : "good"}>{RESOLUTION_LABEL[log.resolution]}</DsStatusPill>
  : log.cause ? <DsStatusPill tone={log.cause === "AI_ERROR" ? "neutral" : "warn"}>{CAUSES[log.cause].label}</DsStatusPill>
  : <DsStatusPill>Không có dấu hiệu lỗi</DsStatusPill>;

const columns: DsColumn<ChatbotLog>[] = [
  { key: "message", header: "Người dùng hỏi", cell: (log) => <strong className="kun-clip">{log.message}</strong> },
  { key: "cause", header: "Tình trạng", cell: statusOf },
  { key: "user", header: "Người hỏi", cell: (log) => personName(log.user) },
  { key: "time", header: "Lúc", cell: (log) => formatVietnamDateTime(log.createdAt) },
];

export function KunConversations() {
  const [view, setView] = useState<ChatbotReviewView>("todo");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ChatbotLog | null>(null);
  const term = useDebouncedValue(search.trim());
  const filters = useMemo(() => ({ view, search: term || undefined, page, limit: 20 }), [page, term, view]);
  const query = useDashboardChatbotLogs(filters);
  const data = query.data;
  const pagination = data?.pagination ?? { page, limit: 20, total: 0, totalPages: 1 };

  return (
    <>
      {query.error ? <DsNotice tone="bad">{query.error.message}</DsNotice> : null}
      <DsPanel flush>
        <DsToolbar>
          <div style={{ minWidth: 180, flex: "1 1 260px" }}>
            <DsInput aria-label="Tìm cuộc trò chuyện" value={search} placeholder="Gõ câu hỏi, tên hoặc số điện thoại" onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          {data ? <span className="ds-hint">Người dùng khen {data.rating.helpful} câu, chê {data.rating.notHelpful} câu</span> : null}
        </DsToolbar>
        <DsTabs label="Lọc câu trả lời" items={REVIEW_VIEWS.map((item) => ({ ...item, count: data?.counts[item.id] }))} value={view} onChange={(id) => { setView(id as ChatbotReviewView); setPage(1); }} />
        <DsDataTable
          caption="Các câu Kun đã trả lời"
          columns={columns}
          rows={data?.items ?? []}
          rowKey={(log) => log.id}
          loading={query.isLoading}
          emptyTitle={view === "todo" && !term ? "Không còn câu nào cần xử lý" : "Không có câu nào phù hợp"}
          onRowClick={setSelected}
        />
        <div className="ds-pager">
          <span>{pagination.total} câu · trang {pagination.page}/{pagination.totalPages || 1}</span>
          <span style={{ display: "flex", gap: 8 }}>
            <DsButton disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</DsButton>
            <DsButton disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Sau</DsButton>
          </span>
        </div>
      </DsPanel>
      {selected ? <ConversationPane key={selected.id} log={selected} onClose={() => setSelected(null)} /> : null}
    </>
  );
}

function ConversationPane({ log, onClose }: { log: ChatbotLog; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [showAll, setShowAll] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [busy, setBusy] = useState(false);
  const session = useDashboardChatbotSession(log.sessionId ?? undefined);
  const logs = session.data?.logs ?? [log];
  const index = Math.max(logs.findIndex((item) => item.id === log.id), 0);
  const current = logs[index] ?? log;
  // Mặc định chỉ hiện câu đang xem và hai câu ngay trước, đủ để hiểu ngữ cảnh.
  const shown = showAll ? logs : logs.slice(Math.max(index - 2, 0), index + 1);
  const canResolve = can(user, "chatbot.config");

  const resolve = async (resolution: ChatbotLog["resolution"]) => {
    setBusy(true);
    try {
      const { count } = await apiRequest<{ count: number }>(`/dashboard/chatbot/logs/${log.id}/resolution`, { method: "PATCH", body: { resolution } });
      toast.success(!resolution ? "Đã mở lại câu này" : count > 1 ? `Đã ghi nhận cho ${count} câu giống nhau` : "Đã ghi nhận");
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardChatbot });
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Chưa ghi nhận được, thử lại sau");
    } finally {
      setBusy(false);
    }
  };

  if (drafting) {
    return <FaqEditorDialog faq={null} draft={{ question: log.message, logId: log.id }} onClose={() => setDrafting(false)} onChanged={() => { refreshFAQs(queryClient); onClose(); }} />;
  }

  const footer = !canResolve ? undefined : log.resolution ? (
    <DsButton disabled={busy} onClick={() => void resolve(null)}>Mở lại</DsButton>
  ) : (
    <>
      <DsButton disabled={busy} onClick={() => void resolve("NO_ACTION")}>Không cần sửa</DsButton>
      <DsButton disabled={busy} onClick={() => void resolve("RULE")}>Báo sửa quy tắc</DsButton>
      {can(user, "content.manage") ? <DsButton variant="primary" disabled={busy} onClick={() => setDrafting(true)}>Soạn câu trả lời</DsButton> : null}
    </>
  );

  return (
    <DsPane title={personName(log.user)} badge={statusOf(log)} onClose={onClose} footer={footer}>
      {log.cause && !log.resolution ? (
        <DsNotice tone="info">
          <span>
            {CAUSES[log.cause].advice}
            {log.feedback === "NOT_HELPFUL" ? ` Người dùng đã chê${log.feedbackReason ? `: "${feedbackReasonLabel(log.feedbackReason)}"` : ", không nêu lý do"}.` : ""}
          </span>
        </DsNotice>
      ) : null}
      {session.isLoading && log.sessionId ? <DsLoading label="Đang tải cuộc trò chuyện…" /> : null}
      {session.error ? <DsNotice tone="bad">{session.error.message}</DsNotice> : null}
      <ol className="kun-chat" aria-label="Cuộc trò chuyện">
        {shown.map((item) => (
          <li key={item.id} className={item.id === log.id ? "is-current" : undefined}>
            <time dateTime={item.createdAt}>{formatVietnamDateTime(item.createdAt)}</time>
            <p className="kun-chat__user">{item.message}</p>
            <p className="kun-chat__kun">{item.response}</p>
          </li>
        ))}
      </ol>
      {logs.length > shown.length || showAll ? (
        <div><DsButton onClick={() => setShowAll(!showAll)}>{showAll ? "Thu gọn" : `Xem cả ${logs.length} câu`}</DsButton></div>
      ) : null}
      {current.sources?.length ? (
        <section aria-label="Nguồn Kun đã dùng">
          <strong>Nguồn Kun đã dùng</strong>
          <ul className="kun-sources">
            {current.sources.map((source) => {
              const place = KNOWLEDGE_SOURCES.find((item) => item.type === source.sourceType);
              return <li key={source.id}>{source.title}{place ? <> · <Link className="underline" href={place.href}>Sửa ở {place.editLabel}</Link></> : null}</li>;
            })}
          </ul>
        </section>
      ) : null}
    </DsPane>
  );
}
