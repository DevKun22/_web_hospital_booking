"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsField, DsInput, DsLoading, DsNotice, DsPanel, DsSelect, describedBy, useActionToast } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useDashboardChatbotSettings } from "@/lib/dashboard-chatbot-query";
import { queryKeys } from "@/lib/query-keys";
import type { ChatbotRuntimeValue, ChatbotSettings } from "@/lib/types";

type ChatbotValues = ChatbotRuntimeValue & { isActive: boolean };

const switches = [
  { key: "isActive", label: "Bật trợ lý Kun", hint: "Cho phép hiển thị và sử dụng Kun trên trang công khai." },
  { key: "aiEnabled", label: "Bật trả lời bằng AI", hint: "Cho phép Kun gọi mô hình để trả lời khi phù hợp." },
  { key: "faqEnabled", label: "Bật kho tri thức", hint: "Sử dụng nội dung hỏi đáp, danh mục và bài viết của DevKunCare." },
  { key: "fallbackEnabled", label: "Bật câu trả lời dự phòng", hint: "Dùng câu trả lời có sẵn khi không thể xử lý bằng AI." },
] as const;

const numberFields = [
  { key: "maxSuggestedActions", label: "Số hành động gợi ý", unit: "gợi ý", min: 1, max: 6 },
  { key: "sessionExpiresDays", label: "Thời hạn phiên trò chuyện", unit: "ngày", min: 1, max: 30 },
] as const;

const models = [
  { value: "gemini-flash-lite-latest", label: "Gemini Flash-Lite" },
  { value: "gemini-flash-latest", label: "Gemini Flash" },
];

export function ChatbotConfigurationPanel({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const query = useDashboardChatbotSettings(true);
  const [edits, setEdits] = useState<Partial<ChatbotValues>>({});
  const data = query.data;
  const current: ChatbotValues | undefined = data ? { ...data.value, isActive: data.isActive, ...edits } : undefined;

  const save = useMutation({
    mutationFn: () => apiRequest<ChatbotSettings>("/dashboard/chatbot/settings", { method: "PATCH", body: edits }),
    onSuccess: (next) => {
      setEdits({});
      queryClient.setQueryData(queryKeys.dashboardChatbotSettings, next);
      void queryClient.invalidateQueries({ queryKey: queryKeys.publicChatbotSettings });
    },
  });
  useActionToast({
    notice: save.isSuccess ? "Đã lưu cấu hình Kun" : undefined,
    error: save.error instanceof Error ? save.error.message : undefined,
  });

  const disabled = !canEdit || save.isPending;
  const invalid = current ? numberFields.some(({ key, min, max }) =>
    !Number.isInteger(current[key]) || current[key] < min || current[key] > max,
  ) : false;

  return (
    <section id="cau-hinh-kun" className="scroll-mt-24" aria-label="Cấu hình trợ lý Kun">
      <DsPanel title="Trợ lý tư vấn Kun" actions={canEdit && current ? (
        <DsButton variant="primary" loading={save.isPending} disabled={invalid || !Object.keys(edits).length} onClick={() => save.mutate()}>Lưu cấu hình Kun</DsButton>
      ) : null}>
        {query.isLoading ? <DsLoading label="Đang tải cấu hình Kun…" /> : null}
        {query.error ? <DsNotice tone="bad">{query.error.message}</DsNotice> : null}
        {current ? (
          <div className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {switches.map(({ key, label, hint }) => (
                <label key={key} className="ds-check">
                  <input type="checkbox" checked={current[key]} disabled={disabled} onChange={(event) => setEdits({ ...edits, [key]: event.target.checked })} />
                  <span><strong>{label}</strong><small className="ds-hint block">{hint}</small></span>
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <DsField label="Mô hình trả lời" htmlFor="kun-model" hint="Chọn mô hình dùng khi bật tính năng trả lời bằng AI.">
                <DsSelect id="kun-model" value={current.model} disabled={disabled} aria-describedby="kun-model-hint" onChange={(event) => setEdits({ ...edits, model: event.target.value })}>
                  {models.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  {models.some(({ value }) => value === current.model) ? null : <option value={current.model}>{current.model}</option>}
                </DsSelect>
              </DsField>
              {numberFields.map(({ key, label, unit, min, max }) => {
                const id = `kun-${key}`;
                const hint = `Cho phép ${min}–${max} ${unit}.`;
                const error = Number.isInteger(current[key]) && current[key] >= min && current[key] <= max ? undefined : hint;
                return (
                  <DsField key={key} label={label} htmlFor={id} hint={hint} error={error}>
                    <DsInput id={id} type="number" min={min} max={max} value={current[key]} readOnly={disabled}
                      aria-describedby={describedBy(id, { hint, error })} aria-invalid={Boolean(error)}
                      onChange={(event) => setEdits({ ...edits, [key]: Number(event.target.value) })} />
                  </DsField>
                );
              })}
            </div>
          </div>
        ) : null}
      </DsPanel>
    </section>
  );
}
