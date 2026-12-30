"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, CalendarClock, CalendarDays, ChevronRight, Database, Gauge, KeyRound, ShieldCheck } from "lucide-react";
import { DsButton, DsDialog, DsField, DsInput, DsNotice, DsPanel, DsLoading, describedBy, useActionToast, useConfirm } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { publicPresentationPolicyKey } from "@/lib/public-presentation-policy-client";

const groups = [
  { id: "booking", label: "Chính sách đặt lịch", description: "Thời gian mở đặt, giữ chỗ và giới hạn lịch hẹn.", icon: CalendarDays },
  { id: "lifecycle", label: "Đổi lịch, hủy lịch và nhắc hẹn", description: "Thời hạn tự đổi, tự hủy, thông báo và xử lý không đến khám.", icon: CalendarClock },
  { id: "otp", label: "Xác thực và bảo mật", description: "Hiệu lực mã OTP, giới hạn gửi và bảo vệ xác thực.", icon: ShieldCheck },
  { id: "sessions", label: "Phiên và đăng nhập", description: "Thời hạn phiên người khám, nhân sự và bảo vệ đăng nhập.", icon: KeyRound },
  { id: "kun", label: "Trợ lý Kun", description: "Giới hạn sử dụng và xác nhận thao tác nghiệp vụ.", icon: Bot },
  { id: "api", label: "Giới hạn API", description: "Tần suất yêu cầu và chế độ dự phòng khi Redis lỗi.", icon: Gauge },
  { id: "cache", label: "Hiệu năng và bộ nhớ đệm", description: "Thời gian làm mới dữ liệu website.", icon: Database },
];

type PolicyField = { min: number; max: number; label: string; hint: string; unit: string; group: string; section: string };
type PolicyRelation = { lower: string; lowerFactor: number; upper: string; upperFactor: number; message: string };
type PolicyData = {
  policy: Record<string, number>;
  limits: Record<string, PolicyField>;
  defaults: Record<string, number>;
  relations?: PolicyRelation[];
};

const queryKey = ["dashboard", "policy"];
const switchFields: Record<string, string> = {
  noShowGraceMinutes: "Bật tự động ghi nhận không đến khám",
  maxPatientReschedules: "Cho phép người khám tự đổi lịch",
};

export function PolicyPanel({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => apiRequest<PolicyData>("/dashboard/policy"),
  });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [group, setGroup] = useState("booking");
  const [review, setReview] = useState(false);
  const confirm = useConfirm();

  const changes = data ? Object.entries(edits).filter(([key, value]) => value.trim() === "" || Number(value) !== data.policy[key]) : [];
  const invalid = new Set(changes.filter(([key, value]) => {
    const field = data?.limits[key];
    const number = Number(value);
    return !field || value.trim() === "" || !Number.isInteger(number) || number < field.min || number > field.max;
  }).map(([key]) => key));

  const valueOf = (key: string) => Number(edits[key] ?? data?.policy[key]);
  const conflicts = invalid.size ? [] : (data?.relations ?? []).filter(({ lower, lowerFactor, upper, upperFactor }) =>
    changes.some(([key]) => key === lower || key === upper) && valueOf(lower) * lowerFactor > valueOf(upper) * upperFactor);

  const currentGroup = groups.find((item) => item.id === group)!;
  const fields = Object.entries(data?.limits ?? {}).filter(([, field]) => field.group === group);
  const sections = Object.entries(fields.reduce<Record<string, [string, PolicyField][]>>((result, entry) => {
    (result[entry[1].section] ??= []).push(entry);
    return result;
  }, {}));

  const onDone = (next: PolicyData) => {
    setEdits({});
    setReview(false);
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
  const canSave = !busy && changes.length > 0 && !invalid.size && !conflicts.length;
  const changedInGroup = changes.filter(([key]) => data?.limits[key]?.group === group).length;
  const setValue = (key: string, value: string) => setEdits((current) => ({ ...current, [key]: value }));

  const askReset = async () => {
    if (await confirm({
      title: "Khôi phục toàn bộ cấu hình?",
      message: "Toàn bộ tham số sẽ trở về mặc định, bao gồm đặt lịch, xác thực và phiên đăng nhập. Các chỉnh sửa chưa lưu cũng bị bỏ.",
      confirmLabel: "Khôi phục toàn bộ",
      tone: "danger",
    })) reset.mutate();
  };
  // Sửa bản nháp qua cùng đường lưu PUT để vẫn kiểm tra cả các quan hệ liên nhóm.
  const resetGroup = () => {
    if (!data) return;
    setEdits((current) => ({ ...current, ...Object.fromEntries(fields.map(([key]) => [key, String(data.defaults[key])])) }));
  };

  const renderField = (key: string, field: PolicyField) => {
    const id = `policy-${key}`;
    const value = edits[key] ?? String(data!.policy[key]);
    const isOff = Boolean(switchFields[key]) && value === "0";
    const fieldError = invalid.has(key) ? `Nhập số nguyên từ ${field.min} đến ${field.max} ${field.unit}.` : undefined;
    const hint = `${field.hint} Mặc định: ${data!.defaults[key]} ${field.unit}. Phạm vi: ${field.min}–${field.max} ${field.unit}.`;
    return (
      <DsField key={key} label={field.label} htmlFor={id} hint={hint} error={fieldError}>
        {switchFields[key] ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!isOff} disabled={!canEdit || busy}
              className="size-4 accent-[var(--ds-accent)]"
              onChange={(event) => setValue(key, event.target.checked ? String(data!.policy[key] > 0 ? data!.policy[key] : data!.defaults[key] > 0 ? data!.defaults[key] : key === "noShowGraceMinutes" ? 30 : 1) : "0")} />
            {switchFields[key]}
          </label>
        ) : null}
        <div className="flex items-center gap-2">
          <DsInput id={id} type="number" inputMode="numeric" min={field.min} max={field.max}
            className="min-w-0 flex-1" readOnly={!canEdit || busy || isOff}
            aria-invalid={Boolean(fieldError)} aria-describedby={describedBy(id, { error: fieldError, hint })}
            value={value} onChange={(event) => setValue(key, event.target.value)} />
          <span aria-hidden="true" className="shrink-0 text-sm text-[var(--ds-muted)]">{field.unit}</span>
        </div>
        {changes.some(([changedKey]) => changedKey === key) ? <span className="text-xs text-[var(--ds-accent)]">Đang áp dụng: {data!.policy[key]} {field.unit}</span> : null}
      </DsField>
    );
  };

  const ruleSummary = (section: string) => {
    if (section === "Hạn chế hủy lịch liên tục" && ["cancelBurstLimit", "cancelWindowHours", "cancelCooldownMinutes"].every((key) => data?.limits[key] && !invalid.has(key))) {
      return <DsNotice>Khi tài khoản hủy từ {valueOf("cancelBurstLimit")} lịch đã xác nhận trong {valueOf("cancelWindowHours")} giờ gần nhất, hệ thống tạm chặn đặt mới trong {valueOf("cancelCooldownMinutes")} phút tính từ lần hủy gần nhất.</DsNotice>;
    }
    if (section === "Chính sách đổi và hủy lịch" && ["patientCancelCutoffHours", "maxPatientReschedules"].every((key) => data?.limits[key] && !invalid.has(key))) {
      const cutoff = valueOf("patientCancelCutoffHours");
      return <DsNotice>Hạn tự đổi hoặc hủy: {cutoff === 0 ? "trước giờ bắt đầu khám" : `trước giờ khám ít nhất ${cutoff} giờ (không tính đúng mốc hết hạn)`}. {valueOf("maxPatientReschedules") === 0 ? "Đã tắt tự đổi lịch." : `Tối đa ${valueOf("maxPatientReschedules")} lần tự đổi trên một chuỗi lịch.`}</DsNotice>;
    }
    return null;
  };

  return (
    <DsPanel title="Tham số dùng chung" actions={canEdit ? (
      <div className="flex flex-wrap items-center gap-2">
        <DsButton disabled={busy || !data} onClick={() => void askReset()}>Khôi phục toàn bộ</DsButton>
        <DsButton variant="primary" loading={save.isPending} disabled={!canSave} onClick={() => setReview(true)}>
          {changes.length ? `Lưu thay đổi (${changes.length})` : "Lưu thay đổi"}
        </DsButton>
      </div>
    ) : null}>
      {isLoading ? <DsLoading label="Đang tải cấu hình…" className="ds-loading--page" /> : null}
      {error ? <DsNotice tone="bad">{error instanceof Error ? error.message : "Không tải được cấu hình"} <DsButton onClick={() => void refetch()}>Thử lại</DsButton></DsNotice> : null}
      {data ? (
        <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
          <nav aria-label="Nhóm cấu hình" className="grid content-start gap-2 lg:border-r lg:border-[var(--ds-line)] lg:pr-4">
            {groups.map((item, index) => {
              const changed = changes.filter(([key]) => data.limits[key]?.group === item.id).length;
              const hasError = [...invalid].some((key) => data.limits[key]?.group === item.id) || conflicts.some(({lower, upper}) => data.limits[lower]?.group === item.id || data.limits[upper]?.group === item.id);
              const Icon = item.icon;
              return <div key={item.id}>
                {index === 0 || index === 5 ? <p className="mb-2 mt-1 text-xs font-semibold uppercase tracking-wide text-[var(--ds-muted)]">{index === 0 ? "Nghiệp vụ và bảo mật" : "Cấu hình nâng cao"}</p> : null}
                <button type="button" aria-pressed={group === item.id} onClick={() => setGroup(item.id)}
                  className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium ${group === item.id ? "bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]" : "hover:bg-[var(--ds-sunken)]"}`}>
                  <Icon size={18} className="shrink-0" /><span className="flex-1">{item.label}</span>
                  {hasError ? <span className="text-xs text-[var(--ds-bad)]" aria-label="Có lỗi">!</span> : null}
                  {changed ? <span className="text-xs">({changed})</span> : null}
                  <ChevronRight size={14} className="shrink-0" />
                </button>
              </div>;
            })}
          </nav>
          <div className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h3 className="text-lg font-semibold">{currentGroup.label}</h3><p className="ds-hint">{currentGroup.description}</p></div>
              {canEdit ? <DsButton disabled={busy || !fields.some(([key]) => valueOf(key) !== data.defaults[key])}
                onClick={resetGroup}>Đặt nhóm về mặc định</DsButton> : null}
            </div>
            {!canEdit ? <DsNotice>Tài khoản của bạn có quyền xem cấu hình.</DsNotice> : null}
            {changedInGroup > 0 ? <DsNotice>{changedInGroup} thay đổi trong nhóm chưa được lưu.</DsNotice> : null}
            {invalid.size ? <DsNotice tone="warn">Sửa {invalid.size} giá trị chưa hợp lệ trước khi lưu.</DsNotice> : null}
            {conflicts.map(({ message }) => <DsNotice key={message} tone="warn">{message}</DsNotice>)}
            {sections.map(([section, entries]) => <section key={section} className="rounded-lg border border-[var(--ds-line)] p-4">
              <h4 className="mb-3 font-semibold">{section}</h4>
              <div className="grid gap-x-6 gap-y-4 xl:grid-cols-2">{entries.map(([key, field]) => renderField(key, field))}</div>
              {ruleSummary(section) ? <div className="mt-4">{ruleSummary(section)}</div> : null}
            </section>)}
          </div>
        </div>
      ) : null}
      <DsDialog open={review} onOpenChange={setReview} title="Xác nhận thay đổi cấu hình" size="lg"
        description="Kiểm tra các giá trị đang áp dụng và giá trị mới trước khi lưu. Thay đổi có thể ảnh hưởng tới các quy trình và phiên đang hoạt động."
        footer={<><DsButton disabled={busy} onClick={() => setReview(false)}>Quay lại</DsButton><DsButton variant="primary" loading={save.isPending} disabled={!canSave} onClick={() => save.mutate()}>Xác nhận lưu</DsButton></>}>
        <div className="grid gap-2">
          {changes.map(([key, value]) => <div key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--ds-line)] p-3">
            <span className="font-medium">{data?.limits[key]?.label}</span>
            <span className="ds-num">{data?.policy[key]} → <strong>{value}</strong> {data?.limits[key]?.unit}</span>
          </div>)}
        </div>
        {mutationError instanceof Error ? <DsNotice tone="bad">{mutationError.message}</DsNotice> : null}
      </DsDialog>
    </DsPanel>
  );
}
