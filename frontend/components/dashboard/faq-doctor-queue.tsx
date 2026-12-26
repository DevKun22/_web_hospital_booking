"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FaqReview } from "@/components/dashboard/faq-review";
import { DsPane, DsPanel, DsStatusPill } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { refreshFAQs } from "@/lib/faq-refresh";
import type { DashboardFAQ } from "@/lib/types";

/** Câu hỏi đáp về bệnh hoặc thuốc đang chờ bác sĩ duyệt; không có câu nào thì không hiện gì. */
export function FaqDoctorQueue() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<DashboardFAQ | null>(null);
  const query = useQuery({ queryKey: ["dashboard", "faqs", "for-doctor"], queryFn: () => apiRequest<{ items: DashboardFAQ[] }>("/dashboard/faqs/for-doctor") });
  const items = query.data?.items ?? [];
  if (!items.length) return null;

  return (
    <>
      <DsPanel flush title="Câu hỏi đáp chờ bác sĩ duyệt">
        {items.map((faq) => (
          <button key={faq.id} type="button" className="ds-listrow" onClick={() => setSelected(faq)}>
            <span className="ds-listrow__main">
              <strong>{faq.pending?.question}</strong>
              <small>{faq.approvedAt ? "Sửa câu đang dùng" : "Câu mới"} · {faq.pending?.submittedByName} soạn</small>
            </span>
            <DsStatusPill tone="warn">Chờ duyệt</DsStatusPill>
          </button>
        ))}
      </DsPanel>
      {selected ? (
        <DsPane title="Duyệt câu hỏi đáp" onClose={() => setSelected(null)}>
          <FaqReview faq={selected} onDone={() => { setSelected(null); refreshFAQs(queryClient); }} />
        </DsPane>
      ) : null}
    </>
  );
}
