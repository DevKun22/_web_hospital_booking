"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DsButton, DsEmptyState, DsLoading, DsNotice, DsPanel, DsSelect, DsStatusPill, DsToolbar } from "@/components/ds";
import { FaqEditorDialog } from "@/components/dashboard/faq-editor-dialog";
import { useDashboardFAQs } from "@/lib/dashboard-site-settings-query";
import { FAQ_STAGE, faqCategoryLabels, faqCategoryName, getFAQStage, type FAQStage } from "@/lib/faq-ui";
import { refreshFAQs } from "@/lib/faq-refresh";
import type { DashboardFAQ } from "@/lib/types";

// Nhóm "Hỏi đáp": danh sách có lọc; soạn, duyệt và lịch sử nằm trong hộp thoại dùng chung với trang Trợ lý Kun.
export function FaqsTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState("");
  const [stage, setStage] = useState<FAQStage | "">("");
  const [editing, setEditing] = useState<{ faq: DashboardFAQ | null } | null>(null);

  const filters = useMemo(() => ({ category: category || undefined }), [category]);
  const query = useDashboardFAQs(filters, canManage);
  const faqs = (query.data ?? []).filter((faq) => !stage || getFAQStage(faq) === stage);

  return (
    <>
      {query.error ? <DsNotice tone="bad">{query.error instanceof Error ? query.error.message : "Không tải được câu hỏi thường gặp"}</DsNotice> : null}
      <DsPanel flush>
        <DsToolbar>
          <div style={{ minWidth: 160, flex: "1 1 200px" }}>
            <DsSelect aria-label="Lọc theo nhóm" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">Mọi nhóm</option>
              {Object.entries(faqCategoryLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </DsSelect>
          </div>
          <div style={{ minWidth: 140 }}>
            <DsSelect aria-label="Lọc theo trạng thái" value={stage} onChange={(event) => setStage(event.target.value as FAQStage | "")}>
              <option value="">Mọi trạng thái</option>
              {Object.entries(FAQ_STAGE).map(([value, { label }]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </DsSelect>
          </div>
          <DsButton variant="primary" onClick={() => setEditing({ faq: null })}>Soạn câu hỏi</DsButton>
        </DsToolbar>
        {query.isLoading ? (
          <DsLoading />
        ) : faqs.length ? (
          <div role="listbox" aria-label="Danh sách câu hỏi thường gặp">
            {faqs.map((faq) => {
              const { label, tone } = FAQ_STAGE[getFAQStage(faq)];
              return (
                <button key={faq.id} type="button" role="option" className="ds-listrow" aria-selected={editing?.faq?.id === faq.id} onClick={() => setEditing({ faq })}>
                  <span className="ds-listrow__main">
                    <strong>{faq.question}</strong>
                    <small>{faqCategoryName(faq.category)} · {faq.showOnWeb ? "Hiện trên web" : "Ẩn trên web"} · {faq.useInChatbot ? "Kun có dùng" : "Kun không dùng"}</small>
                  </span>
                  <DsStatusPill tone={tone}>{label}</DsStatusPill>
                </button>
              );
            })}
          </div>
        ) : (
          <DsEmptyState title="Chưa có câu hỏi phù hợp" />
        )}
      </DsPanel>
      {editing ? <FaqEditorDialog faq={editing.faq} onClose={() => setEditing(null)} onChanged={() => refreshFAQs(queryClient)} /> : null}
    </>
  );
}
