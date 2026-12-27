"use client";

import { useEffect, useRef, useState } from "react";
import { insuranceCodeError } from "@/lib/health-insurance";
import { FIELD_CLASS } from "./profile-parts";

/** Ô mã thẻ BHYT của hồ sơ bản thân và người thân: sai hình thức thì báo dưới ô và chưa cho lưu. */
export function InsuranceCodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [left, setLeft] = useState(false);
  const error = insuranceCodeError(value);
  useEffect(() => input.current?.setCustomValidity(error), [error]);
  return (
    <div className="text-sm font-semibold">
      <label htmlFor="insurance-code">Mã thẻ BHYT <span className="text-[var(--public-danger)]">*</span></label>
      <input ref={input} id="insurance-code" className={FIELD_CLASS} value={value} onChange={(event) => onChange(event.target.value)} onBlur={() => setLeft(true)} aria-invalid={left && error ? true : undefined} aria-describedby="insurance-code-hint" autoComplete="off" />
      <p id="insurance-code-hint" className={`mt-1 text-xs font-normal ${left && error ? "text-[var(--public-danger)]" : "text-[var(--public-muted)]"}`}>
        {left && error ? error : "Nhập như trên thẻ. Quầy tiếp nhận sẽ đối chiếu thẻ khi bạn đến khám."}
      </p>
    </div>
  );
}
