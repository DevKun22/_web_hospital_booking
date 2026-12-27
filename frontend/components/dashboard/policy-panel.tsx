"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DsButton, DsField, DsInput, DsNotice, DsPanel, DsLoading, DsTabs, describedBy, useActionToast, useConfirm } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { publicPresentationPolicyKey } from "@/lib/public-presentation-policy-client";

const groups = [
  { id: "booking", label: "Đặt lịch" },
  { id: "otp", label: "Xác thực OTP" },
  { id: "sessions", label: "Phiên và đăng nhập" },
  { id: "api", label: "Giới hạn API" },
  { id: "cache", label: "Bộ nhớ đệm web" },
];

type PolicyField = { min: number; max: number; label: string; hint: string; unit: string; group: string };
type PolicyRelation = { lower: string; lowerFactor: number; upper: string; upperFactor: number; message: string };
type PolicyData = {
  policy: Record<string, number>;
  limits: Record<string, PolicyField>;
  defaults: Record<string, number>;
  relations?: PolicyRelation[];
};

const queryKey = ["dashboard", "policy"];

export function PolicyPanel({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => apiRequest<PolicyData>("/dashboard/policy"),
  });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [group, setGroup] = useState("booking");
  const confirm = useConfirm();

  const changes = data ? Object.entries(edits).filter(([key, value]) => value === "" || Number(value) !== data.policy[key]) : [];
  const invalid = new Set(changes.filter(([key, value]) => {
    const field = data?.limits[key];
    const number = Number(value);
    return !field || value.trim() === "" || !Number.isInteger(number) || number < field.min || number > field.max;
  }).map(([key]) => key));

  const valueOf = (key: string) => Number(edits[key] ?? data?.policy[key]);
  // Chỉ xét cặp có tham số đang sửa, cùng quy tắc với máy chủ.
  const conflicts = invalid.size ? [] : (data?.relations ?? []).filter(({ lower, lowerFactor, upper, upperFactor }) =>
    changes.some(([key]) => key === lower || key === upper) && valueOf(lower) * lowerFactor > valueOf(upper) * upperFactor);

  const onDone = (next: PolicyData) => {
    setEdits({});
    queryClient.setQueryData(queryKey, next);
    void queryClient.invalidateQueries({ queryKey: publicPresentationPolicyKey });
  };

  const save = useMutation({
    mutationFn: () => apiRequest<PolicyData>("/dashboard/policy", {
      method: "PUT",
      body: Object.fromEntries(changes.map(([key, value]) => [key, Number(value)])),
    }),
    onSuccess: onDone,
  });
  const reset = useMutation({
    mutationFn: () => apiRequest<PolicyData>("/dashboard/policy", { method: "DELETE" }),
    onSuccess: onDone,
  });
  const mutationError = save.error ?? reset.error;
  useActionToast({
    notice: save.isSuccess ? "Đã lưu cấu hình" : reset.isSuccess ? "Đã khôi phục mặc định" : undefined,
    error: mutationError instanceof Error ? mutationError.message : undefined,
  });
  const busy = save.isPending || reset.isPending;

  const askReset = async () => {
    if (await confirm({
      title: "Khôi phục toàn bộ tham số về mặc định?",
      message: "Thao tác này áp dụng cho cả năm nhóm tham số trên trang, bao gồm đặt lịch, xác thực và phiên đăng nhập.",
      confirmLabel: "Khôi phục",
      tone: "danger",
    })) reset.mutate();
  };

  return (
    <DsPanel title="Tham số dùng chung" actions={canEdit ? (
      <div className="flex flex-wrap items-center gap-2">
        <DsButton disabled={busy || !data} onClick={() => void askReset()}>Khôi phục mặc định</DsButton>
        <DsButton variant="primary" loading={save.isPending} disabled={busy || !changes.length || invalid.size > 0 || conflicts.length > 0} onClick={() => save.mutate()}>
          {changes.length ? `Lưu thay đổi (${changes.length})` : "Lưu thay đổi"}
        </DsButton>
      </div>
    ) : null}>
      {isLoading ? <DsLoading label="Đang tải cấu hình…" className="ds-loading--page" /> : null}
      {error ? (
        <DsNotice tone="bad">
          {error instanceof Error ? error.message : "Không tải được cấu hình"}
          <DsButton onClick={() => void refetch()}>Thử lại</DsButton>
        </DsNotice>
      ) : null}
      {data ? (
        <div className="grid gap-5">
          <DsTabs label="Nhóm tham số" items={groups.map((item) => {
            const changed = changes.filter(([key]) => data.limits[key]?.group === item.id).length;
            return { ...item, label: changed ? `${item.label} (${changed})` : item.label };
          })} value={group} onChange={setGroup} />
          {!canEdit ? <DsNotice>Tài khoản của bạn có quyền xem cấu hình.</DsNotice> : null}
          {invalid.size ? <DsNotice tone="warn">Sửa {invalid.size} giá trị chưa hợp lệ trước khi lưu.</DsNotice> : null}
          {conflicts.map(({ message }) => <DsNotice key={message} tone="warn">{message}</DsNotice>)}
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(data.limits).filter(([, field]) => field.group === group).map(([key, field]) => {
              const id = `policy-${key}`;
              const fieldError = invalid.has(key) ? `Nhập số nguyên từ ${field.min} đến ${field.max} ${field.unit}.` : undefined;
              const hint = `${field.hint} Khoảng cho phép ${field.min}–${field.max} ${field.unit}. Mặc định ${data.defaults[key]} ${field.unit}.`;
              return (
                <DsField key={key} label={field.label} htmlFor={id} hint={hint} error={fieldError}>
                  <DsInput
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={field.min}
                    max={field.max}
                    readOnly={!canEdit || busy}
                    aria-invalid={Boolean(fieldError)}
                    aria-describedby={describedBy(id, { error: fieldError, hint })}
                    value={edits[key] ?? String(data.policy[key])}
                    onChange={(event) => setEdits((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </DsField>
              );
            })}
          </div>
        </div>
      ) : null}
    </DsPanel>
  );
}
