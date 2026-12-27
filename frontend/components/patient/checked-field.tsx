"use client";

import { useEffect, useId, useRef, useState, type HTMLAttributes } from "react";
import { insuranceCodeError } from "@/lib/health-insurance";
import { FIELD_CLASS } from "./profile-parts";

type CheckedFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Trả câu báo lỗi; chuỗi rỗng là hợp lệ. */
  check: (value: string) => string;
  /** Giá trị đang lưu: chưa đổi thì không bắt sửa, để dữ liệu cũ không chặn việc lưu ô khác. */
  saved?: string;
  hint?: string;
  required?: boolean;
  maxLength?: number;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
};

/** Ô có kiểm hình thức trong hồ sơ bản thân và người thân: sai thì báo ngay dưới ô khi rời đi và chưa cho lưu. */
export function CheckedField({ label, value, onChange, check, saved, hint, required, maxLength, inputMode }: CheckedFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [left, setLeft] = useState(false);
  const error = saved !== undefined && saved !== "" && value === saved ? "" : check(value);
  useEffect(() => input.current?.setCustomValidity(error), [error]);
  const message = left && error ? error : hint;
  return (
    <div className="text-sm font-semibold">
      <label htmlFor={id}>{label}{required ? <span className="text-[var(--public-danger)]"> *</span> : null}</label>
      <input ref={input} id={id} className={FIELD_CLASS} value={value} maxLength={maxLength} inputMode={inputMode} onChange={(event) => onChange(event.target.value)} onBlur={() => setLeft(true)} aria-invalid={left && error ? true : undefined} aria-describedby={message ? `${id}-hint` : undefined} autoComplete="off" />
      {message ? <p id={`${id}-hint`} role={left && error ? "alert" : undefined} className={`mt-1 text-xs font-normal ${left && error ? "text-[var(--public-danger)]" : "text-[var(--public-muted)]"}`}>{message}</p> : null}
    </div>
  );
}

export function InsuranceCodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <CheckedField label="Mã thẻ BHYT" required value={value} onChange={onChange} check={insuranceCodeError} maxLength={50} hint="Nhập như trên thẻ. Quầy tiếp nhận sẽ đối chiếu thẻ khi bạn đến khám." />;
}
