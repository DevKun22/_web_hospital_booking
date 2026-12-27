"use client";

import { useEffect, useRef, useState } from "react";
import { InsuranceCodeField } from "./checked-field";
import { FIELD_CLASS, FormSection, StateBadge } from "./profile-parts";
import { LIMIT } from "@/lib/person-fields";
import { declaresNone, HEALTH_FIELDS, NO_HEALTH_ISSUE, type HealthDraft } from "@/lib/person-health";

type InsuranceDraft = { hasBHYT: boolean; healthInsuranceCode: string; registeredHospital: string };

const SECONDARY = "public-button-secondary inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold";

/** Thẻ BHYT trong hồ sơ: thêm, sửa, hoặc không dùng nữa (hỏi lại trước khi xóa). */
export function InsuranceSection({ value, onChange }: { value: InsuranceDraft; onChange: (patch: Partial<InsuranceDraft>) => void }) {
  const [confirming, setConfirming] = useState(false);
  const remove = () => {
    setConfirming(false);
    onChange({ hasBHYT: false, healthInsuranceCode: "", registeredHospital: "" });
  };
  if (!value.hasBHYT) {
    return (
      <FormSection title="Thẻ BHYT" badge={<StateBadge tone="warn">Chưa có thẻ</StateBadge>}>
        <p className="text-sm text-[var(--public-text-soft)]">Có thẻ thì thêm một lần, lần sau đặt lịch được điền sẵn.</p>
        <button type="button" onClick={() => onChange({ hasBHYT: true })} className={`${SECONDARY} mt-3`}>Thêm thẻ BHYT</button>
      </FormSection>
    );
  }
  const typed = Boolean(value.healthInsuranceCode.trim() || value.registeredHospital.trim());
  return (
    <FormSection title="Thẻ BHYT" badge={<StateBadge tone="ok">Kiểm tại quầy</StateBadge>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <InsuranceCodeField value={value.healthInsuranceCode} onChange={(healthInsuranceCode) => onChange({ healthInsuranceCode })} />
        <label className="text-sm font-semibold">
          Nơi đăng ký khám ban đầu
          <input className={FIELD_CLASS} value={value.registeredHospital} maxLength={LIMIT.hospital} onChange={(event) => onChange({ registeredHospital: event.target.value })} aria-describedby="registered-hospital-hint" />
          <span id="registered-hospital-hint" className="mt-1 block text-xs font-normal text-[var(--public-muted)]">Ghi đúng như trên thẻ.</span>
        </label>
      </div>
      <p className="mt-3 text-sm text-[var(--public-text-soft)]">Mang thẻ hoặc CCCD để quầy tiếp nhận kiểm tra.</p>
      {confirming ? (
        <div role="group" aria-label="Xác nhận không dùng thẻ" className="mt-3 rounded-lg bg-[var(--public-danger-soft)] p-3">
          <p className="text-sm font-semibold">Không dùng thẻ này nữa?</p>
          <p className="mt-1 text-sm text-[var(--public-text-soft)]">Mã thẻ và nơi đăng ký sẽ bị xóa khỏi hồ sơ khi bạn bấm Lưu thay đổi.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setConfirming(false)} className={SECONDARY}>Giữ thẻ</button>
            <button type="button" onClick={remove} className="inline-flex min-h-11 items-center rounded-lg bg-[var(--public-danger)] px-4 text-sm font-semibold text-white">Xóa thẻ</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => (typed ? setConfirming(true) : remove())} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--public-danger)] underline underline-offset-4">Không dùng thẻ nữa</button>
      )}
    </FormSection>
  );
}

function HealthChoice({ field, value, onChange }: { field: (typeof HEALTH_FIELDS)[number]; value: string; onChange: (value: string) => void }) {
  const none = declaresNone(value);
  // Đã chọn "Có" nhưng chưa gõ gì thì chỉ ô này biết; giữ chữ đã gõ để bấm qua lại không mất.
  const [wantsText, setWantsText] = useState(false);
  const typed = useRef(none ? "" : value);
  const hasIssue = !none && (wantsText || value !== "");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const missing = hasIssue && !value.trim();
  useEffect(() => textarea.current?.setCustomValidity(missing ? "Ghi nội dung, hoặc chọn Không có." : ""), [missing]);

  const chip = (active: boolean) => `min-h-11 rounded-full border px-4 text-sm font-semibold ${active ? "border-[var(--public-primary)] bg-[var(--public-primary-soft)] text-[var(--public-primary)]" : "border-[var(--public-border)]"}`;
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold">{field.title}</legend>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={none} className={chip(none)} onClick={() => { setWantsText(false); onChange(NO_HEALTH_ISSUE); }}>Không có</button>
        <button type="button" aria-pressed={hasIssue} className={chip(hasIssue)} onClick={() => { if (hasIssue) return; setWantsText(true); onChange(typed.current); }}>Có</button>
        {none || hasIssue ? (
          <button type="button" aria-label={`Bỏ khai ${field.title.toLowerCase()}`} className="min-h-11 px-2 text-sm text-[var(--public-muted)] underline underline-offset-4" onClick={() => { typed.current = ""; setWantsText(false); onChange(""); }}>Bỏ khai</button>
        ) : (
          <span className="text-sm text-[var(--public-muted)]">Chưa khai</span>
        )}
      </div>
      {hasIssue ? (
        <label className="mt-3 block text-sm font-semibold">
          {field.question}
          <textarea ref={textarea} className={`${FIELD_CLASS} min-h-20 py-3`} placeholder={field.hint} value={value} maxLength={field.key === "allergies" ? LIMIT.allergies : LIMIT.clinical} onChange={(event) => { typed.current = event.target.value; setWantsText(true); onChange(event.target.value); }} />
        </label>
      ) : null}
    </fieldset>
  );
}

type HealthSectionProps = {
  value: HealthDraft;
  onChange: (patch: Partial<HealthDraft>) => void;
  /** Có nội dung mới mà chưa từng đồng ý. */
  needsConsent: boolean;
  consent: boolean;
  onConsent: (value: boolean) => void;
};

/** Dị ứng và tiền sử: mỗi mục chọn Không có hoặc Có, chỉ hỏi đồng ý ở lần đầu. */
export function HealthSection({ value, onChange, needsConsent, consent, onConsent }: HealthSectionProps) {
  return (
    <FormSection title="Dị ứng và tiền sử">
      <div className="space-y-5">
        {HEALTH_FIELDS.map((field) => <HealthChoice key={field.key} field={field} value={value[field.key]} onChange={(text) => onChange({ [field.key]: text })} />)}
      </div>
      {needsConsent ? (
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-[var(--public-border)] p-4 text-sm">
          <input type="checkbox" required className="mt-1 h-4 w-4" checked={consent} onChange={(event) => onConsent(event.target.checked)} />
          <span><strong>Đồng ý cho cơ sở khám lưu thông tin sức khỏe này.</strong> Chỉ hỏi lần đầu, xóa được bất cứ lúc nào.</span>
        </label>
      ) : null}
    </FormSection>
  );
}
