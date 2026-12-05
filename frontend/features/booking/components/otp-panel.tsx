import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { DebugOtpBox } from "@/components/ui/debug-otp-box";
import { OTP_LENGTH, OtpInput } from "@/components/ui/otp-input";
import { DialogError } from "@/features/booking/components/dialog-error";
import type { BookingFlow } from "@/features/booking/use-booking-flow";

export const formatCountdown = (seconds: number) => {
  const safe = Math.max(0, seconds);
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
};

export function OtpPanel({ flow, leaving, onStay }: { flow: BookingFlow; leaving: boolean; onStay: () => void }) {
  const { state, dispatch, resendCooldown, actions } = flow;
  const { pending, otp, submitting, draft, otpError } = state;
  const { verifyOtp } = actions;

  // Đủ 6 số thì tự xác nhận, mỗi mã chỉ tự gửi một lần (lỗi mạng thì người dùng bấm Xác nhận để thử lại).
  const sent = useRef("");
  useEffect(() => {
    if (otp.length < OTP_LENGTH) {
      sent.current = "";
      return;
    }
    if (submitting || sent.current === otp) return;
    sent.current = otp;
    void verifyOtp();
  }, [otp, submitting, verifyOtp]);

  if (!pending) return null;
  const email = draft.patientEmail.trim();

  if (leaving) {
    return (
      <div className="space-y-4" role="group" aria-label="Xác nhận đóng">
        <p className="text-sm leading-6">Lịch chưa được đặt. Đóng bây giờ sẽ trả lại khung giờ đang giữ.</p>
        <DialogError message={state.error} />
        <div className="flex flex-col gap-2">
          <button type="button" data-autofocus onClick={onStay} className="public-button-primary min-h-12 rounded-lg px-4 text-base font-semibold">Nhập mã tiếp</button>
          <button type="button" onClick={() => void actions.abandonPending()} disabled={submitting} className="public-button-secondary min-h-11 rounded-lg px-4 text-sm font-semibold text-[var(--public-danger)]">Trả khung giờ và đóng</button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void verifyOtp();
      }}
    >
      <p className="text-sm leading-6 text-[var(--public-text-soft)]">
        {email ? <>Mã đã gửi tới <strong className="break-all text-[var(--public-ink)]">{email}</strong>. </> : "Mã đã gửi tới email đặt lịch. "}
        Lịch chỉ được đặt sau khi mã đúng.
      </p>
      {pending.otpDeliveryStatus === "FAILED" ? <DialogError message="Chưa gửi được mã. Bấm Gửi lại mã để thử lại." /> : null}
      <DebugOtpBox otp={pending.debugOtp} onFill={(value) => dispatch({ type: "otp_changed", otp: value })} />
      <div>
        <OtpInput id="otp-code" value={otp} onChange={(value) => dispatch({ type: "otp_changed", otp: value })} invalid={Boolean(otpError)} describedBy={otpError ? "otp-code-message" : undefined} />
        {otpError ? <p id="otp-code-message" role="alert" className="mt-2 text-center text-sm font-medium text-[var(--public-danger)]">{otpError}</p> : null}
      </div>
      <DialogError message={state.error} />
      <button type="submit" disabled={submitting || otp.length !== OTP_LENGTH} aria-busy={submitting} className="public-button-primary flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold disabled:opacity-60">
        {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        Xác nhận
      </button>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <button type="button" onClick={() => void actions.resendOtp()} disabled={submitting || resendCooldown > 0} className="min-h-11 font-semibold text-[var(--public-primary)] underline underline-offset-4 disabled:text-[var(--public-muted)] disabled:no-underline">
          {resendCooldown > 0 ? `Gửi lại sau ${resendCooldown} giây` : "Gửi lại mã"}
        </button>
        <button type="button" onClick={() => void actions.abandonPending()} disabled={submitting} className="min-h-11 font-semibold text-[var(--public-danger)] underline underline-offset-4 disabled:opacity-60">Trả khung giờ</button>
      </div>
    </form>
  );
}
