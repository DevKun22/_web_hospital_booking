"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DsButton, DsLoading, DsNotice, DsStatusPill, useConfirm, useToast } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatVietnamDateTime } from "@/lib/date";
import { can } from "@/lib/permissions";
import type { FAQVersions } from "@/lib/types";

// Các bản đã dùng của một câu hỏi đáp; bấm dùng lại là áp dụng ngay, bản hiện tại vẫn nằm trong lịch sử.
export function FaqHistory({ faqId, onRestored }: { faqId: string; onRestored: () => void }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const query = useQuery({ queryKey: ["dashboard", "faqs", "versions", faqId], queryFn: () => apiRequest<FAQVersions>(`/dashboard/faqs/${faqId}/versions`) });
  const canRestore = can(user, "article.publish");

  const restore = async (versionId: string) => {
    if (!(await confirm({ title: "Dùng lại bản này?", message: "Web và Kun đổi sang bản này ngay. Bản đang dùng vẫn được giữ trong lịch sử.", confirmLabel: "Dùng lại" }))) return;
    setBusy(true);
    try {
      await apiRequest(`/dashboard/faqs/${faqId}/restore`, { method: "POST", body: { versionId } });
      toast.success("Đã dùng lại bản cũ");
      onRestored();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Chưa dùng lại được, thử lại sau");
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) return <DsLoading />;
  if (query.error) return <DsNotice tone="bad">{query.error.message}</DsNotice>;
  const { items, disliked } = query.data ?? { items: [], disliked: 0 };
  if (!items.length) return <p className="ds-hint">Câu này chưa sửa lần nào nên chưa có bản cũ. Từ lần duyệt tới, bản đang dùng sẽ được giữ ở đây.</p>;

  return (
    <ol className="faq-versions" aria-label="Các bản đã dùng">
      {items.map((item) => (
        <li key={item.id}>
          <div className="faq-versions__head">
            <span>
              {formatVietnamDateTime(item.approvedAt)} · {item.first ? "Bản có từ trước" : `${item.restored ? "Dùng lại bởi" : "Duyệt bởi"} ${item.approvedByName ?? "nhân sự"}${item.selfApproved ? " (tự duyệt)" : ""}`}
            </span>
            {item.current ? (
              <DsStatusPill tone={disliked ? "warn" : "good"}>{disliked ? `Đang dùng · bị chê ${disliked} lần` : "Đang dùng"}</DsStatusPill>
            ) : canRestore ? (
              <DsButton disabled={busy} onClick={() => void restore(item.id)}>Dùng lại</DsButton>
            ) : null}
          </div>
          <strong>{item.content.question}</strong>
          <p>{item.content.answer}</p>
        </li>
      ))}
    </ol>
  );
}
