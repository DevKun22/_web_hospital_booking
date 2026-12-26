"use client";

import { useState } from "react";
import { DsButton, DsField, DsNotice, DsTextarea, useToast } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatVietnamDateTime } from "@/lib/date";
import { faqNeedsDoctor, getFAQChanges } from "@/lib/faq-ui";
import { can } from "@/lib/permissions";
import type { DashboardFAQ } from "@/lib/types";

// Bản chờ duyệt của một câu hỏi đáp: chỉ nêu phần đổi so với bản đang dùng, kèm nút duyệt hoặc trả lại. Dùng chung cho quản trị và bác sĩ.
export function FaqReview({ faq, onDone }: { faq: DashboardFAQ; onDone: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = faq.pending;
  if (!pending) return null;
  const medical = faqNeedsDoctor(faq);
  const canApprove = can(user, medical ? "article.review" : "article.publish");

  const send = async (path: "approve" | "return", body: Record<string, string>, done: string) => {
    setBusy(true);
    try {
      await apiRequest(`/dashboard/faqs/${faq.id}/${path}`, { method: "POST", body: { submittedAt: pending.submittedAt, ...body } });
      toast.success(done);
      onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Chưa gửi được, thử lại sau");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Bản chờ duyệt" className="grid gap-3">
      <p className="ds-hint" style={{ margin: 0 }}>
        {pending.submittedByName || "Nhân sự"} gửi lúc {formatVietnamDateTime(pending.submittedAt)}. {faq.approvedAt ? "Web và Kun vẫn dùng bản cũ cho tới khi duyệt." : "Câu mới, web và Kun chưa dùng."}
      </p>
      {pending.returned ? <DsNotice tone="warn">{pending.returned.byName} trả lại: {pending.returned.reason}</DsNotice> : null}
      <dl className="faq-diff">
        {getFAQChanges(faq.approvedAt ? faq : null, pending).map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            {row.from ? <dd><del>{row.from}</del></dd> : null}
            <dd><ins>{row.to || "Để trống"}</ins></dd>
          </div>
        ))}
      </dl>
      {pending.returned ? null : !canApprove ? (
        <DsNotice tone="info">{medical ? "Câu này nói về bệnh hoặc thuốc, đang chờ bác sĩ duyệt ở mục Kiến thức sức khỏe." : "Đang chờ quản trị viên duyệt."}</DsNotice>
      ) : reason === null ? (
        <div className="ds-form-actions">
          <DsButton disabled={busy} onClick={() => setReason("")}>Trả lại</DsButton>
          <DsButton variant="primary" loading={busy} onClick={() => void send("approve", {}, "Đã duyệt, web và Kun dùng bản mới")}>Duyệt</DsButton>
        </div>
      ) : (
        <>
          <DsField label="Cần sửa gì" htmlFor="faq-return-reason" required>
            <DsTextarea id="faq-return-reason" rows={2} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          </DsField>
          <div className="ds-form-actions">
            <DsButton disabled={busy} onClick={() => setReason(null)}>Quay lại</DsButton>
            <DsButton variant="primary" loading={busy} disabled={!reason.trim()} onClick={() => void send("return", { reason: reason.trim() }, "Đã trả lại người soạn")}>Gửi trả lại</DsButton>
          </div>
        </>
      )}
    </section>
  );
}
