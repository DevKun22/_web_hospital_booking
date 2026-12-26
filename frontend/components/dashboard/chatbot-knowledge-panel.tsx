"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { DsButton, DsDataTable, DsKeyValue, DsLoading, DsNotice, DsPanel, useToast, type DsColumn } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { formatVietnamDateTime } from "@/lib/date";
import { KNOWLEDGE_SOURCES } from "@/lib/kun-review";

// Kho tri thức của Kun: đang có gì, sửa ở đâu. Kho tự cập nhật vài giây sau mỗi lần sửa trong trang quản trị; nút cập nhật dành cho lúc cần chắc chắn.

type KnowledgeStats = {
  total: number;
  embedded: number;
  embeddingConfigured: boolean;
  embeddingModel: string;
  lastUpdatedAt: string | null;
  byType: Record<string, { sources: number; chunks: number }>;
};

type SyncResult = { created: number; updated: number; deleted: number; embedded: number; embeddingError: string | null; stats: KnowledgeStats };

type TypeRow = { type: string; label: string; editLabel: string; href: string; sources: string; chunks: number };

const columns: DsColumn<TypeRow>[] = [
  { key: "label", header: "Loại dữ liệu", cell: (row) => <strong>{row.label}</strong> },
  { key: "sources", header: "Số nguồn", cell: (row) => row.sources },
  { key: "chunks", header: "Số đoạn", cell: (row) => row.chunks },
  { key: "edit", header: "Sửa ở", cell: (row) => <Link className="underline" href={row.href}>{row.editLabel}</Link> },
];

const QUERY_KEY = ["dashboard", "chatbot", "knowledge"];

export function ChatbotKnowledgePanel({ canSync }: { canSync: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<SyncResult | null>(null);
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: () => apiRequest<KnowledgeStats>("/dashboard/chatbot/knowledge"), staleTime: 30_000 });
  const stats = query.data;
  const rows: TypeRow[] = KNOWLEDGE_SOURCES.map(({ unit, ...item }) => {
    const entry = stats?.byType[item.type];
    return { ...item, sources: `${entry?.sources ?? 0} ${unit}`, chunks: entry?.chunks ?? 0 };
  });

  const sync = async () => {
    setSyncing(true);
    try {
      const result = await apiRequest<SyncResult>("/dashboard/chatbot/knowledge/sync", { method: "POST" });
      setLastSync(result);
      queryClient.setQueryData(QUERY_KEY, result.stats);
      toast.success(result.created + result.updated + result.deleted === 0 ? "Kho tri thức đã là bản mới nhất" : `Đã cập nhật: thêm ${result.created}, sửa ${result.updated}, xóa ${result.deleted} đoạn`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không cập nhật được kho tri thức");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <DsPanel title="Kho tri thức" flush={false}>
      <div style={{ display: "grid", gap: 12, maxWidth: 860 }}>
        <p className="ds-hint" style={{ margin: 0 }}>
          Kun chỉ trả lời câu hỏi thông tin từ những nguồn dưới đây. Sửa ở đâu thì kho tự cập nhật vài giây sau đó. Bài viết chưa xuất bản và câu hỏi đáp chưa duyệt không nằm trong kho.
        </p>
        {query.isLoading ? <DsLoading label="Đang tải kho tri thức..." /> : null}
        {query.error ? <DsNotice tone="bad">{query.error instanceof Error ? query.error.message : "Không tải được kho tri thức"}</DsNotice> : null}
        {stats ? (
          <>
            <DsDataTable
              caption="Nội dung Kun đang biết"
              columns={columns}
              rows={rows}
              rowKey={(row) => row.type}
              emptyTitle="Kho chưa có nội dung"
            />
            <p className="ds-hint" style={{ margin: 0 }}>
              Số nguồn là số bài, bác sĩ, gói... đang có. Số đoạn là số mảnh Kun tìm kiếm; một bài viết dài được cắt theo từng mục nên một bài thành nhiều đoạn.
            </p>
            <DsKeyValue
              items={[
                { label: "Tìm theo ý nghĩa", value: stats.embeddingConfigured ? `${stats.embedded}/${stats.total} đoạn đã sẵn sàng` : "Chưa cấu hình khóa API" },
                { label: "Cập nhật lần cuối", value: stats.lastUpdatedAt ? formatVietnamDateTime(stats.lastUpdatedAt) : "Chưa có" },
              ]}
            />
            {stats.total === 0 ? <DsNotice tone="warn">Kho chưa có đoạn nào. Bấm Cập nhật ngay để dựng lần đầu.</DsNotice> : null}
            {stats.embeddingConfigured && stats.total > 0 && stats.embedded < stats.total ? (
              <DsNotice tone="warn">Một số đoạn mới tìm được theo từ khóa, chưa tìm được theo ý nghĩa. Bấm Cập nhật ngay để thử lại.</DsNotice>
            ) : null}
            {!stats.embeddingConfigured ? <DsNotice tone="warn">Chưa có khóa API Gemini trên máy chủ: chatbot chỉ tìm theo từ khóa và dùng câu trả lời dự phòng.</DsNotice> : null}
          </>
        ) : null}
        {lastSync?.embeddingError ? <DsNotice tone="bad">Chưa chuẩn bị xong phần tìm theo ý nghĩa: {lastSync.embeddingError}</DsNotice> : null}
        <div>
          <DsButton variant="primary" loading={syncing} disabled={!canSync} onClick={() => void sync()}>
            Cập nhật ngay
          </DsButton>
          {!canSync ? <span className="ds-hint" style={{ marginLeft: 8 }}>Chỉ quản trị viên được cập nhật.</span> : null}
        </div>
      </div>
    </DsPanel>
  );
}
