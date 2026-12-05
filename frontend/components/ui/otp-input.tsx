import type { Ref } from "react";

export const OTP_LENGTH = 6;

export const otpDigits = (value: string) => value.replace(/\D/g, "").slice(0, OTP_LENGTH);

// Ô nhập mã 6 số dùng chung (đăng nhập người khám, đặt lịch, đăng nhập quản trị): sáu ô để nhìn, một ô nhập thật phủ lên trên,
// nên dán mã và tự điền mã từ tin nhắn hoạt động như ô thường. Màu lấy từ biến --otp-* để mỗi giao diện tự đặt.
export function OtpInput({ value, onChange, id, label = "Mã xác thực 6 chữ số", invalid, describedBy, inputRef }: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  label?: string;
  invalid?: boolean;
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const active = Math.min(value.length, OTP_LENGTH - 1);
  return (
    <span className="otp-field" data-invalid={invalid || undefined}>
      <span className="otp-field__boxes" aria-hidden="true">
        {Array.from({ length: OTP_LENGTH }, (_, index) => (
          <span key={index} className="otp-field__box" data-active={index === active || undefined}>{value[index] ?? ""}</span>
        ))}
      </span>
      <input
        id={id}
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(otpDigits(event.target.value))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        data-autofocus
      />
    </span>
  );
}
