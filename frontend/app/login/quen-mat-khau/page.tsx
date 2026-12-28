"use client";

import { FormEvent, Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/branding/brand-logo";
import { DsButton, DsField, DsInput, DsNotice, DsRoot, describedBy } from "@/components/ds";
import { DebugOtpBox } from "@/components/ui/debug-otp-box";
import { OTP_LENGTH, OtpInput, otpDigits } from "@/components/ui/otp-input";
import { ApiError, apiRequest } from "@/lib/api";
import { BRAND_NAME } from "@/lib/brand";
import { maskContactForDisplay } from "@/lib/mask-contact";

type Step = "email" | "code" | "password" | "done";
type Asked = { expiresIn: number; resendAfterSeconds: number; debugOtp?: string };

const STEPS: { id: Step; label: string }[] = [
  { id: "email", label: "1 Email" },
  { id: "code", label: "2 Mã OTP" },
  { id: "password", label: "3 Mật khẩu mới" },
];
const TITLES: Record<Step, string> = { email: "Quên mật khẩu", code: "Nhập mã OTP", password: "Đặt mật khẩu mới", done: "Đã đặt mật khẩu mới" };
const MIN_PASSWORD = 8;

const send = <T,>(path: string, body: Record<string, string>) =>
  apiRequest<T>(`/auth/dashboard/password-reset${path}`, { method: "POST", body, suppressAuthExpired: true });
const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Chưa thực hiện được. Vui lòng thử lại.");

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [debugOtp, setDebugOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [expiresLeft, setExpiresLeft] = useState(0);
  const [resendLeft, setResendLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== "code") return;
    const id = window.setInterval(() => {
      setExpiresLeft((current) => Math.max(0, current - 1));
      setResendLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step]);

  const run = async (work: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await work();
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError && err.code === "OTP_COOLDOWN" && err.retryAfterSeconds) setResendLeft(err.retryAfterSeconds);
      if (err instanceof ApiError && err.code === "PASSWORD_RESET_EXPIRED") {
        setOtp("");
        setPassword("");
        setConfirm("");
        setStep("email");
      }
    } finally {
      setBusy(false);
    }
  };

  const askCode = () =>
    run(async () => {
      const asked = await send<Asked>("", { email });
      setDebugOtp(asked.debugOtp ?? "");
      setExpiresLeft(asked.expiresIn);
      setResendLeft(asked.resendAfterSeconds);
      setOtp("");
      setStep("code");
      window.requestAnimationFrame(() => otpRef.current?.focus());
    });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === "email") return void askCode();
    if (step === "code") {
      return void run(async () => {
        try {
          setResetToken((await send<{ resetToken: string }>("/verify", { email, otp })).resetToken);
          setStep("password");
        } catch (err) {
          setOtp("");
          window.requestAnimationFrame(() => otpRef.current?.focus());
          throw err;
        }
      });
    }
    if (password.length < MIN_PASSWORD) return setError(`Mật khẩu mới tối thiểu ${MIN_PASSWORD} ký tự`);
    if (password !== confirm) return setError("Hai mật khẩu chưa khớp");
    void run(async () => {
      await send("/complete", { resetToken, newPassword: password });
      setPassword("");
      setConfirm("");
      setResetToken("");
      setStep("done");
    });
  };

  const lead: Record<Step, string> = {
    email: "Nhập email của tài khoản nội bộ để nhận mã đặt lại mật khẩu.",
    code: `Nếu ${maskContactForDisplay(email)} có tài khoản nội bộ, mã 6 số đã được gửi tới đó. Nếu chưa thấy, hãy kiểm tra cả thư rác.`,
    password: "Mật khẩu từ 8 ký tự và khác mật khẩu cũ.",
    done: "Mọi thiết bị đang đăng nhập đã bị đăng xuất. Hãy đăng nhập lại bằng mật khẩu mới.",
  };

  return (
    <DsRoot className="ds-login">
      <main className="ds-login__main">
        <div className="ds-login__card">
          <div className="ds-login__top">
            <Link href="/" className="ds-login__brand" aria-label={`${BRAND_NAME} - Trang chủ`}>
              <BrandLogo variant="horizontal" size="md" />
            </Link>
            <Link href="/login" className="ds-btn">
              <ArrowLeft aria-hidden="true" />
              Đăng nhập
            </Link>
          </div>

          {step !== "done" ? (
            <ol className="ds-login__steps" aria-label="Các bước đặt lại mật khẩu" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {STEPS.map((item, index) => (
                <Fragment key={item.id}>
                  {index ? <i aria-hidden="true" /> : null}
                  <li aria-current={step === item.id ? "step" : undefined}>{item.label}</li>
                </Fragment>
              ))}
            </ol>
          ) : null}

          <h1>{TITLES[step]}</h1>
          <p className="ds-login__lead">{lead[step]}</p>
          {error ? <DsNotice tone="bad">{error}</DsNotice> : null}

          {step === "done" ? (
            <Link href="/login" className="ds-btn ds-btn--primary ds-btn--lg">
              Đăng nhập
            </Link>
          ) : (
            <form className="ds-login__form" onSubmit={submit}>
              {step === "email" ? (
                <DsField label="Email" htmlFor="reset-email" required>
                  <DsInput id="reset-email" type="email" inputMode="email" autoComplete="username email" autoFocus required value={email} onChange={(event) => setEmail(event.target.value)} />
                </DsField>
              ) : null}

              {step === "code" ? (
                <>
                  <DebugOtpBox otp={debugOtp} onFill={(value) => setOtp(otpDigits(value))} />
                  <DsField label="Mã OTP" htmlFor="reset-otp" hint={expiresLeft > 0 ? `Mã còn hiệu lực ${formatClock(expiresLeft)}` : "Mã đã hết hạn, hãy gửi lại mã mới"}>
                    <OtpInput id="reset-otp" label="Mã OTP 6 số" inputRef={otpRef} value={otp} onChange={setOtp} invalid={Boolean(error)} describedBy={describedBy("reset-otp", { hint: "x" })} />
                  </DsField>
                </>
              ) : null}

              {step === "password" ? (
                <>
                  <DsField label="Mật khẩu mới" htmlFor="reset-password" required>
                    <span className="ds-input-wrap">
                      <DsInput id="reset-password" type={show ? "text" : "password"} autoComplete="new-password" maxLength={72} autoFocus required value={password} onChange={(event) => setPassword(event.target.value)} />
                      <button type="button" onClick={() => setShow((current) => !current)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={show}>
                        {show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                      </button>
                    </span>
                  </DsField>
                  <DsField label="Nhập lại mật khẩu mới" htmlFor="reset-confirm" required>
                    <DsInput id="reset-confirm" type={show ? "text" : "password"} autoComplete="new-password" maxLength={72} required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
                  </DsField>
                </>
              ) : null}

              <DsButton type="submit" variant="primary" size="lg" disabled={busy || (step === "code" && (otp.length !== OTP_LENGTH || expiresLeft === 0))}>
                {busy ? <Loader2 className="ds-spin" aria-hidden="true" /> : null}
                {step === "email" ? "Gửi mã" : step === "code" ? "Tiếp tục" : "Đổi mật khẩu"}
              </DsButton>

              {step === "code" ? (
                <div className="ds-login__row">
                  <button type="button" className="ds-login__link" onClick={() => void askCode()} disabled={busy || resendLeft > 0}>
                    {resendLeft > 0 ? `Gửi lại mã sau ${resendLeft} giây` : "Gửi lại mã"}
                  </button>
                  <button
                    type="button"
                    className="ds-login__link"
                    onClick={() => {
                      setError("");
                      setStep("email");
                    }}
                  >
                    Đổi email
                  </button>
                </div>
              ) : null}
            </form>
          )}

          <p className="ds-login__foot">Không chia sẻ mã OTP với bất kỳ ai, kể cả người tự nhận là quản trị hệ thống.</p>
        </div>
      </main>
    </DsRoot>
  );
}
