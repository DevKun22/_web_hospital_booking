"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsField, DsInput, DsLoading, DsNotice, DsPanel, DsSelect, describedBy, useActionToast, useConfirm } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useDashboardChatbotSettings } from "@/lib/dashboard-chatbot-query";
import { queryKeys } from "@/lib/query-keys";
import type { ChatbotRuntimeValue, ChatbotSettings } from "@/lib/types";

type ChatbotValues = ChatbotRuntimeValue & { isActive: boolean };

const switches = [
  { key: "isActive", label: "Bật trợ lý Kun", hint: "Tắt thì nút Kun biến mất trên web và app." },
  { key: "aiEnabled", label: "Bật trả lời bằng AI", hint: "Tắt thì Kun chỉ hiểu các câu quen thuộc và nút bấm, không diễn đạt lại nội dung." },
  { key: "faqEnabled", label: "Bật kho tri thức", hint: "Tắt thì Kun không trả lời câu hỏi thông tin, chỉ còn giúp đặt và tra lịch." },
  { key: "fallbackEnabled", label: "Bật câu trả lời dự phòng", hint: "Tắt thì khi AI lỗi, người dùng thấy báo lỗi thay vì câu trả lời có sẵn." },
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
  const confirm = useConfirm();
  const query = useDashboardChatbotSettings(true);
  const [edits, setEdits] = useState<Partial<ChatbotValues>>({});
  const data = query.data;
  const current: ChatbotValues | undefined = data ? { ...data.value, isActive: data.isActive, ...edits } : undefined;

  const applied = (next: ChatbotSettings) => {
    setEdits({});
    queryClient.setQueryData(queryKeys.dashboardChatbotSettings, next);
    void queryClient.invalidateQueries({ queryKey: queryKeys.publicChatbotSettings });
  };
  const save = useMutation({
    mutationFn: () => apiRequest<ChatbotSettings>("/dashboard/chatbot/settings", { method: "PATCH", body: edits }),
    onSuccess: applied,
  });
  const undo = useMutation({ mutationFn: () => apiRequest<ChatbotSettings>("/dashboard/chatbot/settings/undo", { method: "POST" }), onSuccess: applied });
  const failure = save.error ?? undo.error;
  useActionToast({
    notice: save.isSuccess ? "Đã lưu cấu hình Kun" : undo.isSuccess ? "Đã khôi phục giá trị trước lần sửa gần nhất" : undefined,
    error: failure instanceof Error ? failure.message : undefined,
  });
  const askUndo = async () => {
    if (await confirm({ title: "Khôi phục giá trị trước?", message: "Các mục trong lần sửa gần nhất trở về giá trị cũ và áp dụng ngay.", confirmLabel: "Khôi phục" })) {
      save.reset();
      undo.mutate();
    }
  };

  const disabled = !canEdit || save.isPending || undo.isPending;
  const invalid = current ? numberFields.some(({ key, min, max }) =>
    !Number.isInteger(current[key]) || current[key] < min || current[key] > max,
  ) : false;

  return (
    <section aria-label="Cài đặt trợ lý Kun">
      <DsPanel title="Cách Kun hoạt động" actions={canEdit && current ? (
        <>
          <DsButton loading={undo.isPending} disabled={disabled} onClick={() => void askUndo()}>Khôi phục trước đó</DsButton>
          <DsButton variant="primary" loading={save.isPending} disabled={disabled || invalid || !Object.keys(edits).length} onClick={() => { undo.reset(); save.mutate(); }}>Lưu cài đặt</DsButton>
        </>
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
