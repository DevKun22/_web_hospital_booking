"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChatbotKnowledgePanel } from "@/components/dashboard/chatbot-knowledge-panel";
import {
  DsButton,
  DsDataTable,
  DsEmptyState,
  DsInput,
  DsKeyValue,
  DsNotice,
  DsPageHeader,
  DsPane,
  DsPanel,
  DsSelect,
  DsSplit,
  DsStatusPill,
  DsTabs,
  DsToolbar,
  type DsColumn,
  DsLoading,
} from "@/components/ds";
import { useAuth } from "@/lib/auth";
import {
  useDashboardChatbotLogs,
  useDashboardChatbotOverview,
  useDashboardChatbotSession,
  useDashboardChatbotSessions,
} from "@/lib/dashboard-chatbot-query";
import { formatVietnamDateTime } from "@/lib/date";
import { can } from "@/lib/permissions";
import type { ChatbotLog, ChatbotSession, ChatbotSessionDetail, Pagination } from "@/lib/types";
import { useDebouncedValue } from "@/lib/use-debounced-value";

// Trợ lý tư vấn: bốn góc nhìn bằng tab (tổng quan, phiên, nhật ký, cấu hình). Ở tab Phiên, chọn một phiên thì khung chi tiết
// mở cạnh danh sách. Ô tìm gõ là lọc.

type TabKey = "overview" | "sessions" | "logs" | "settings";

const emptyPagination: Pagination = { page: 1, limit: 20, total: 0, totalPages: 1 };

const tabs: { id: TabKey; label: string }[] = [
  { id: "overview", label: "Tổng quan" },
  { id: "sessions", label: "Phiên" },
  { id: "logs", label: "Nhật ký" },
  { id: "settings", label: "Cấu hình" },
];

const formatDateTime = (value?: string | null) => (value ? formatVietnamDateTime(value) : "-");

const summarizeJson = (value: unknown) => {
  if (!value) return "-";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "-";
  }
};

const displayParticipant = (item: ChatbotSession | ChatbotSessionDetail | ChatbotLog) => item.user?.phone || item.user?.fullName || (item.user ? "Người khám" : "Khách vãng lai");

function Bar({ label, count, max, color }: { label: string; count: number; max: number; color: string }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <span>{label}</span>
        <span className="ds-num">{count}</span>
      </div>
      <div style={{ marginTop: 4, height: 8, borderRadius: 999, background: "var(--ds-sunken)" }}>
        <div style={{ height: 8, borderRadius: 999, background: color, width: `${Math.max((count / max) * 100, 6)}%` }} />
      </div>
    </div>
  );
}

function Pager({ pagination, onPage, unit }: { pagination: Pagination; onPage: (updater: (page: number) => number) => void; unit: string }) {
  return (
    <div className="ds-pager">
      <span>
        {pagination.total} {unit} · trang {pagination.page}/{pagination.totalPages || 1}
      </span>
      <span style={{ display: "flex", gap: 8 }}>
        <DsButton disabled={pagination.page <= 1} onClick={() => onPage((current) => Math.max(current - 1, 1))}>
          Trước
        </DsButton>
        <DsButton disabled={pagination.page >= pagination.totalPages} onClick={() => onPage((current) => current + 1)}>
          Sau
        </DsButton>
      </span>
    </div>
  );
}

export default function ChatbotPage() {
  const { user } = useAuth();
  const canView = can(user, "chatbot.view");
  const canAdmin = can(user, "chatbot.config");
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionStatus, setSessionStatus] = useState("");
  const [sessionPage, setSessionPage] = useState(1);
  const [selectedSessionId, setSelectedSessionId] = useState<string | undefined>(undefined);
  const [logSearch, setLogSearch] = useState("");
  const [logIntent, setLogIntent] = useState("");
  const [logPage, setLogPage] = useState(1);

  // Gõ đến đâu lọc đến đó (chờ ngừng gõ một chút rồi mới gọi máy chủ).
  const appliedSessionSearch = useDebouncedValue(sessionSearch.trim());
  const appliedLogSearch = useDebouncedValue(logSearch.trim());
  const appliedLogIntent = useDebouncedValue(logIntent.trim());

  const sessionQuery = useMemo(() => ({ search: appliedSessionSearch || undefined, isActive: sessionStatus || undefined, page: sessionPage, limit: 20 }), [appliedSessionSearch, sessionPage, sessionStatus]);
  const logQuery = useMemo(() => ({ search: appliedLogSearch || undefined, intent: appliedLogIntent || undefined, page: logPage, limit: 20 }), [appliedLogIntent, appliedLogSearch, logPage]);

  const overviewQuery = useDashboardChatbotOverview({}, canView && activeTab === "overview");
  const sessionsQuery = useDashboardChatbotSessions(sessionQuery, canView && activeTab === "sessions");
  const logsQuery = useDashboardChatbotLogs(logQuery, canView && activeTab === "logs");
  const selectedSessionQuery = useDashboardChatbotSession(selectedSessionId);
  const overview = overviewQuery.data;
  const sessions = sessionsQuery.data?.items ?? [];
  const sessionPagination = sessionsQuery.data?.pagination ?? emptyPagination;
  const selectedSession = selectedSessionQuery.data ?? null;
  const logs = logsQuery.data?.items ?? [];
  const logPagination = logsQuery.data?.pagination ?? emptyPagination;
  const activeQuery = activeTab === "overview" ? overviewQuery : activeTab === "sessions" ? sessionsQuery : activeTab === "logs" ? logsQuery : undefined;
  const queryFailure = activeQuery?.error || selectedSessionQuery.error;
  const queryError = queryFailure instanceof Error ? queryFailure.message : queryFailure ? "Không tải được dữ liệu trợ lý tư vấn" : "";

  const openSession = (item: { id: string }) => {
    setSelectedSessionId(item.id);
    setActiveTab("sessions");
  };

  const changeTab = (id: string) => {
    setActiveTab(id as TabKey);
    setSelectedSessionId(undefined);
  };

  if (!canView) {
    return (
      <>
        <DsPageHeader title="Trợ lý tư vấn" description="Phân hệ trợ lý tư vấn chỉ dành cho tài khoản được cấp quyền xem" />
        <DsNotice tone="info">Tài khoản của bạn chưa được cấp quyền xem trợ lý tư vấn.</DsNotice>
      </>
    );
  }

  const maxIntent = Math.max(...(overview?.intents.map((item) => item.count) || [1]), 1);
  const maxState = Math.max(...(overview?.states.map((item) => item.count) || [1]), 1);

  const sessionColumns: DsColumn<ChatbotSession>[] = [
    {
      key: "user",
      header: "Người dùng",
      cell: (row) => (
        <div>
          <strong>{row.user?.phone || "-"}</strong>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.user?.fullName || (row.user ? "Người khám" : "Khách vãng lai")}</div>
        </div>
      ),
    },
    {
      key: "intent",
      header: "Nhu cầu / trạng thái",
      cell: (row) => (
        <div>
          {row.currentIntent || "-"}
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{row.currentState || "-"}</div>
        </div>
      ),
    },
    {
      key: "last",
      header: "Tin gần nhất",
      cell: (row) => (
        <div>
          <div style={{ maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.lastMessage || "-"}</div>
          <div style={{ color: "var(--ds-muted)", fontSize: 12 }}>{formatDateTime(row.updatedAt)}</div>
        </div>
      ),
    },
    { key: "count", header: "Tin nhắn", align: "num", cell: (row) => row._count.logs },
    { key: "status", header: "Trạng thái", cell: (row) => <DsStatusPill tone={row.isActive ? "good" : "neutral"}>{row.isActive ? "Đang mở" : "Đã đóng"}</DsStatusPill> },
  ];

  const overviewView = overview ? (
    <div style={{ display: "grid", gap: 16 }}>
      <section aria-label="Số liệu" className="ds-attn-grid">
        {[
          ["Tổng phiên", overview.metrics.totalSessions],
          ["Phiên đang hoạt động", overview.metrics.activeSessions],
          ["Tổng tin nhắn", overview.metrics.totalLogs],
          ["Tỉ lệ hữu ích", overview.metrics.helpfulRate === null ? "Chưa có phản hồi" : `${Math.round(overview.metrics.helpfulRate * 100)}% (${overview.metrics.helpfulCount}/${overview.metrics.helpfulCount + overview.metrics.notHelpfulCount})`],
          ["Tỉ lệ chưa có thông tin", overview.metrics.noInformationRate === null ? "Chưa có dữ liệu" : `${Math.round(overview.metrics.noInformationRate * 100)}% (${overview.metrics.noInformationCount}/${overview.metrics.totalLogs})`],
        ].map(([label, value]) => (
          <div key={label} className="ds-attn">
            <span className="ds-attn__label">{label}</span>
            <strong className="ds-attn__value ds-num">{value}</strong>
          </div>
        ))}
      </section>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", alignItems: "start" }}>
        <DsPanel title="Nhóm nhu cầu phổ biến">
          <div style={{ display: "grid", gap: 12 }}>
            {overview.intents.length ? overview.intents.map((item) => <Bar key={item.intent || "none"} label={item.intent || "Không rõ"} count={item.count} max={maxIntent} color="var(--ds-accent)" />) : <p className="ds-hint" style={{ margin: 0 }}>Chưa ghi nhận nhóm nhu cầu.</p>}
          </div>
        </DsPanel>
        <DsPanel title="Trạng thái hội thoại">
          <div style={{ display: "grid", gap: 12 }}>
            {overview.states.length ? overview.states.map((item) => <Bar key={item.state || "none"} label={item.state || "Không rõ"} count={item.count} max={maxState} color="var(--ds-good)" />) : <p className="ds-hint" style={{ margin: 0 }}>Chưa ghi nhận trạng thái hội thoại.</p>}
          </div>
        </DsPanel>
      </div>
      <DsPanel title="Phiên mới cập nhật" flush>
        {overview.latestSessions.length === 0 ? <DsEmptyState title="Chưa có phiên nào" /> : null}
        {overview.latestSessions.map((item) => (
          <button key={item.id} type="button" className="ds-todo" style={{ width: "100%", textAlign: "left", background: "transparent", border: 0, cursor: "pointer", color: "inherit" }} onClick={() => openSession(item)}>
            <div className="ds-todo__text">
              <strong>{displayParticipant(item)}</strong>
              <small>{item.lastMessage || "-"} · {formatDateTime(item.updatedAt)}</small>
            </div>
            <DsStatusPill tone={item.isActive ? "good" : "neutral"}>{item.isActive ? "Đang mở" : "Đã đóng"}</DsStatusPill>
          </button>
        ))}
      </DsPanel>
    </div>
  ) : null;

  const sessionList = (
    <DsPanel flush>
      <DsToolbar>
        <div style={{ minWidth: 180, flex: "1 1 240px" }}>
          <DsInput
            aria-label="Tìm phiên"
            value={sessionSearch}
            placeholder="Gõ số điện thoại, tin nhắn hoặc phản hồi để lọc"
            onChange={(event) => {
              setSessionSearch(event.target.value);
              setSessionPage(1);
            }}
          />
        </div>
        <div style={{ minWidth: 140, flex: "0 1 180px" }}>
          <DsSelect
            aria-label="Lọc phiên theo trạng thái"
            value={sessionStatus}
            onChange={(event) => {
              setSessionStatus(event.target.value);
              setSessionPage(1);
            }}
          >
            <option value="">Mọi trạng thái</option>
            <option value="true">Đang mở</option>
            <option value="false">Đã đóng</option>
          </DsSelect>
        </div>
      </DsToolbar>
      {selectedSessionId ? (
        sessions.length ? (
          <div role="listbox" aria-label="Danh sách phiên">
            {sessions.map((item) => (
              <button key={item.id} type="button" role="option" className="ds-listrow" aria-selected={item.id === selectedSessionId} onClick={() => openSession(item)}>
                <span className="ds-listrow__main">
                  <strong>{displayParticipant(item)}</strong>
                  <small>{item.lastMessage || "-"}</small>
                </span>
                <DsStatusPill tone={item.isActive ? "good" : "neutral"}>{item._count.logs} tin</DsStatusPill>
              </button>
            ))}
          </div>
        ) : (
          <DsEmptyState title="Chưa có phiên phù hợp" />
        )
      ) : (
        <DsDataTable caption="Danh sách phiên trợ lý tư vấn" columns={sessionColumns} rows={sessions} rowKey={(row) => row.id} loading={sessionsQuery.isLoading} emptyTitle="Chưa có phiên phù hợp" onRowClick={openSession} />
      )}
      <Pager pagination={sessionPagination} onPage={setSessionPage} unit="phiên" />
    </DsPanel>
  );

  const sessionPane = selectedSessionId ? (
    <DsPane
      title="Chi tiết phiên tư vấn"
      badge={selectedSession ? <DsStatusPill tone={selectedSession.isActive ? "good" : "neutral"}>{selectedSession.isActive ? "Đang mở" : "Đã đóng"}</DsStatusPill> : undefined}
      onClose={() => setSelectedSessionId(undefined)}
    >
      {selectedSession ? (
        <div style={{ display: "grid", gap: 12 }}>
          <DsKeyValue
            items={[
              { label: "Người trò chuyện", value: displayParticipant(selectedSession) },
              { label: "Nhu cầu", value: selectedSession.currentIntent || "-" },
              { label: "Trạng thái", value: selectedSession.currentState || "-" },
              { label: "Cập nhật", value: formatDateTime(selectedSession.updatedAt) },
            ]}
          />
          <div>
            <strong style={{ fontSize: 13 }}>Nội dung tạm lưu</strong>
            <pre style={{ margin: "6px 0 0", maxHeight: 176, overflow: "auto", padding: 10, borderRadius: 6, background: "var(--ds-sunken)", fontSize: 12 }}>{summarizeJson(selectedSession.draft)}</pre>
          </div>
          <div className="ds-card">
            <div className="ds-card__head">
              <h3>Trao đổi ({selectedSession.logs.length})</h3>
            </div>
            {selectedSession.logs.map((item) => (
              <div key={item.id} className="ds-labrow">
                <div className="ds-labrow__main">
                  <strong>{item.message}</strong>
                  <small>{item.response}</small>
                  <small>
                    {item.intent || "-"} · {formatDateTime(item.createdAt)}
                  </small>
                </div>
              </div>
            ))}
            {selectedSession.logs.length === 0 ? <p style={{ margin: 0, padding: 14, color: "var(--ds-muted)" }}>Chưa có trao đổi.</p> : null}
          </div>
        </div>
      ) : (
        <p className="ds-hint" style={{ margin: 0 }}>
          Đang tải chi tiết phiên...
        </p>
      )}
    </DsPane>
  ) : null;

  const logsView = (
    <DsPanel flush>
      <DsToolbar>
        <div style={{ minWidth: 180, flex: "1 1 240px" }}>
          <DsInput
            aria-label="Tìm nhật ký"
            value={logSearch}
            placeholder="Gõ tin nhắn, phản hồi hoặc số điện thoại để lọc"
            onChange={(event) => {
              setLogSearch(event.target.value);
              setLogPage(1);
            }}
          />
        </div>
        <div style={{ minWidth: 150, flex: "0 1 220px" }}>
          <DsInput
            aria-label="Lọc theo nhóm nhu cầu"
            value={logIntent}
            placeholder="Nhóm nhu cầu"
            onChange={(event) => {
              setLogIntent(event.target.value);
              setLogPage(1);
            }}
          />
        </div>
      </DsToolbar>
      {logs.length === 0 && !logsQuery.isLoading ? <DsEmptyState title="Chưa có nhật ký phù hợp" /> : null}
      {logs.map((item) => (
        <div key={item.id} className="ds-labrow">
          <div className="ds-labrow__main">
            <strong>{item.message}</strong>
            <small>{item.response}</small>
            <small>
              {displayParticipant(item)} · {item.intent || "Không rõ"} · {formatDateTime(item.createdAt)}
            </small>
          </div>
          {item.sessionId ? (
            <DsButton
              variant="ghost"
              onClick={() => {
                const sessionId = item.sessionId || "";
                setSessionSearch(sessionId);
                setSessionPage(1);
                setSelectedSessionId(undefined);
                setActiveTab("sessions");
              }}
            >
              Xem phiên
            </DsButton>
          ) : null}
        </div>
      ))}
      <Pager pagination={logPagination} onPage={setLogPage} unit="dòng" />
    </DsPanel>
  );

  return (
    <>
      <DsPageHeader title="Trợ lý tư vấn" description="Theo dõi hội thoại và cấu hình trí tuệ nhân tạo. Câu hỏi thường gặp được quản lý chung tại Cấu hình website." />
      <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
        {queryError ? <DsNotice tone="bad">{queryError}</DsNotice> : null}
      </div>
      <DsPanel flush className="ds-tabs-host">
        <DsTabs label="Mục trợ lý tư vấn" items={tabs} value={activeTab} onChange={changeTab} />
      </DsPanel>
      <div style={{ marginTop: 16 }}>
        {activeTab === "overview" ? (overviewQuery.isLoading ? <DsLoading label="Đang tải dữ liệu trợ lý tư vấn..." /> : overviewView) : null}
        {activeTab === "sessions" ? <DsSplit list={sessionList} pane={sessionPane} /> : null}
        {activeTab === "logs" ? logsView : null}
        {activeTab === "settings" ? (
          <div className="grid gap-4">
            <DsPanel title="Cấu hình vận hành">
              <Link className="ds-btn" href="/dashboard/system-configuration#cau-hinh-kun">Mở cấu hình Kun</Link>
            </DsPanel>
            <ChatbotKnowledgePanel canSync={canAdmin} />
          </div>
        ) : null}
      </div>
    </>
  );
}
