"use client";

import { useState } from "react";
import { DsButton, DsEditDialog, DsField, DsInput, DsNotice, DsSelect, DsStatusPill, DsTabs, DsTextarea, useConfirm, useToast } from "@/components/ds";
import { FaqHistory } from "@/components/dashboard/faq-history";
import { FaqReview } from "@/components/dashboard/faq-review";
import { NumberStepper } from "@/components/ui/number-stepper";
import { apiRequest } from "@/lib/api";
import { FAQ_STAGE, faqCategoryLabels, getFAQStage, parseKeywords } from "@/lib/faq-ui";
import type { DashboardFAQ } from "@/lib/types";

// Soạn, duyệt và xem lịch sử một câu hỏi đáp. Mở từ Cài đặt trang, hoặc từ một câu Kun trả lời chưa ổn (draft).

type Props = {
  faq: DashboardFAQ | null;
  /** Câu trò chuyện dẫn tới việc soạn: điền sẵn câu hỏi của người dùng. */
  draft?: { question: string; logId: string };
  onClose: () => void;
  onChanged: () => void;
};

const toForm = (faq: DashboardFAQ | null, question = "") => {
  const content = faq?.pending ?? faq;
  return {
    question: content?.question ?? question,
    answer: content?.answer ?? "",
    category: content?.category ?? "",
    keywords: content?.keywords.join(", ") ?? "",
    isMedical: content?.isMedical ?? false,
    order: faq?.order ?? 0,
    showOnWeb: faq?.showOnWeb ?? true,
    useInChatbot: faq?.useInChatbot ?? true,
  };
};

export function FaqEditorDialog({ faq, draft, onClose, onChanged }: Props) {
  const confirm = useConfirm();
  const toast = useToast();
  const [form, setForm] = useState(() => toForm(faq, draft?.question));
  const [tab, setTab] = useState(faq?.pending && !faq.pending.returned ? "review" : "edit");
  const [busy, setBusy] = useState(false);
  const patch = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }));
  const stage = faq ? FAQ_STAGE[getFAQStage(faq)] : null;

  const finish = () => {
    onChanged();
    onClose();
  };

  const run = async (request: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await request();
      toast.success(done);
      finish();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Chưa lưu được, thử lại sau");
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const body = {
      question: form.question.trim(),
      answer: form.answer.trim(),
      category: form.category || null,
      keywords: parseKeywords(form.keywords),
      isMedical: form.isMedical,
      order: form.order,
      showOnWeb: form.showOnWeb,
      useInChatbot: form.useInChatbot,
      ...(draft ? { logId: draft.logId } : {}),
    };
    return run(
      async () => {
        const saved = await apiRequest<DashboardFAQ>(faq ? `/dashboard/faqs/${faq.id}` : "/dashboard/faqs", { method: faq ? "PATCH" : "POST", body });
        if (draft) await apiRequest(`/dashboard/chatbot/logs/${draft.logId}/resolution`, { method: "PATCH", body: { resolution: "ANSWERED" } });
        return saved;
      },
      "Đã lưu. Nội dung mới được dùng sau khi duyệt.",
    );
  };

  const toggle = () =>
    run(() => apiRequest(`/dashboard/faqs/${faq!.id}`, { method: "PATCH", body: { isActive: !faq!.isActive } }), faq!.isActive ? "Đã ngừng dùng câu này" : "Đã dùng lại câu này");

  const discard = async () => {
    if (!(await confirm({ title: "Bỏ bản nháp này?", message: "Câu này chưa từng được dùng. Bỏ rồi không lấy lại được.", confirmLabel: "Bỏ nháp", tone: "danger" }))) return;
    await run(() => apiRequest(`/dashboard/faqs/${faq!.id}`, { method: "DELETE" }), "Đã bỏ bản nháp");
  };

  return (
    <DsEditDialog
      size="lg"
      title={faq ? "Câu hỏi đáp" : "Soạn câu hỏi đáp"}
      badge={stage ? <DsStatusPill tone={stage.tone}>{stage.label}</DsStatusPill> : undefined}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {faq ? (
          <DsTabs
            label="Phần của câu hỏi đáp"
            value={tab}
            onChange={setTab}
            items={[...(faq.pending ? [{ id: "review", label: "Bản chờ duyệt" }] : []), { id: "edit", label: "Soạn" }, { id: "history", label: "Lịch sử" }]}
          />
        ) : null}
        {tab === "review" && faq ? <FaqReview faq={faq} onDone={finish} /> : null}
        {tab === "history" && faq ? <FaqHistory faqId={faq.id} onRestored={finish} /> : null}
        {tab === "edit" ? (
          <>
            {faq?.pending?.returned ? <DsNotice tone="warn">{faq.pending.returned.byName} trả lại: {faq.pending.returned.reason}</DsNotice> : null}
            <DsField label="Câu hỏi" htmlFor="faq-question" required>
              <DsTextarea id="faq-question" rows={2} value={form.question} onChange={(event) => patch({ question: event.target.value })} />
            </DsField>
            <DsField label="Câu trả lời" htmlFor="faq-answer" required>
              <DsTextarea id="faq-answer" rows={5} value={form.answer} onChange={(event) => patch({ answer: event.target.value })} />
            </DsField>
            <div className="ds-grid-fields">
              <DsField label="Nhóm" htmlFor="faq-category">
                <DsSelect id="faq-category" value={form.category} onChange={(event) => patch({ category: event.target.value })}>
                  <option value="">Chưa phân nhóm</option>
                  {Object.entries(faqCategoryLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </DsSelect>
              </DsField>
              <DsField label="Thứ tự" hint="Số nhỏ hiện trước">
                <NumberStepper label="Thứ tự hiển thị" value={form.order} min={0} max={999} onChange={(order) => patch({ order })} />
              </DsField>
            </div>
            <DsField label="Cách hỏi khác" htmlFor="faq-keywords" hint="Cách nhau bằng dấu phẩy, ví dụ: gửi xe, bãi xe. Giúp Kun nhận ra câu hỏi này.">
              <DsInput id="faq-keywords" value={form.keywords} onChange={(event) => patch({ keywords: event.target.value })} />
            </DsField>
            {[
              { key: "isMedical", label: "Có nói về bệnh hoặc thuốc", hint: "Bác sĩ sẽ là người duyệt" },
              { key: "showOnWeb", label: "Hiện trên trang Hỏi đáp", hint: "Đổi là áp dụng ngay, không cần duyệt" },
              { key: "useInChatbot", label: "Kun được dùng để trả lời", hint: "Đổi là áp dụng ngay, không cần duyệt" },
            ].map(({ key, label, hint }) => (
              <div key={key} className="ds-check">
                <input id={`faq-${key}`} type="checkbox" checked={form[key as "isMedical"]} onChange={(event) => patch({ [key]: event.target.checked })} />
                <label htmlFor={`faq-${key}`}>
                  {label}
                  <small>{hint}</small>
                </label>
              </div>
            ))}
            <div className="ds-form-actions">
              {faq?.approvedAt ? <DsButton disabled={busy} onClick={() => void toggle()}>{faq.isActive ? "Ngừng dùng" : "Dùng lại"}</DsButton> : null}
              {faq && !faq.approvedAt ? <DsButton variant="ghost" disabled={busy} onClick={() => void discard()}>Bỏ nháp</DsButton> : null}
              <DsButton variant="primary" loading={busy} disabled={!form.question.trim() || !form.answer.trim()} onClick={() => void save()}>Lưu, chờ duyệt</DsButton>
            </div>
          </>
        ) : null}
      </div>
    </DsEditDialog>
  );
}
