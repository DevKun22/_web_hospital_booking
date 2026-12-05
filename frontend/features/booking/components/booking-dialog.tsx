"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { ConfirmPanel } from "@/features/booking/components/confirm-panel";
import { formatCountdown, OtpPanel } from "@/features/booking/components/otp-panel";
import { ResultPanel } from "@/features/booking/components/result-panel";
import type { BookingFlow } from "@/features/booking/use-booking-flow";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useDialogHistory } from "@/lib/use-dialog-history";

type BookingDialogMode = "confirm" | "otp" | "result";

const dialogMode = (state: BookingFlow["state"]): BookingDialogMode | null =>
  state.verified ? "result" : state.pending ? "otp" : state.reviewing && state.step === "details" ? "confirm" : null;

// Hộp thoại đặt lịch: kiểm tra thông tin, nhập mã OTP, kết quả. Trang nhập thông tin giữ nguyên phía sau; điện thoại là lớp trượt từ đáy.
export function BookingDialog({ flow }: { flow: BookingFlow }) {
  const mode = dialogMode(flow.state);
  return mode ? <OpenDialog flow={flow} mode={mode} /> : null;
}

function OpenDialog({ flow, mode }: { flow: BookingFlow; mode: BookingDialogMode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const { state, actions, holdSeconds } = flow;
  const { closeReview, finish } = actions;

  // Đóng hộp thoại; trả về true khi vẫn phải giữ lại. Đang giữ khung giờ thì hỏi trước khi trả; đang gửi thì chờ xong.
  const requestClose = useCallback(() => {
    if (state.submitting) return true;
    if (mode === "otp") {
      setLeaving(true);
      return true;
    }
    if (mode === "result") finish();
    else closeReview();
    return false;
  }, [closeReview, finish, mode, state.submitting]);

  useDialogA11y(true, panel, requestClose, { lockScroll: "always" });
  useDialogHistory(true, requestClose);

  // Mỗi trạng thái đưa tiêu điểm tới ô cần nhập, không có thì tới tiêu đề để trình đọc màn hình đọc trạng thái mới.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const target = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>("h2");
      target?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mode, leaving]);

  const title = mode === "confirm" ? (flow.skipsOtp ? "Kiểm tra trước khi đặt" : "Kiểm tra trước khi nhận mã") : mode === "otp" ? "Nhập mã 6 số" : "Đặt lịch thành công";

  return (
    <div
      className="public-site fixed inset-0 z-[var(--z-overlay)] flex items-end justify-center bg-[var(--scrim)] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        // Chỉ bước kiểm tra mới đóng khi bấm ra ngoài; hai bước sau dễ bấm nhầm mà mất phiếu hoặc mã lịch.
        if (mode === "confirm" && event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="login-dialog-rise flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl border border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-ink)] shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center gap-3 border-b border-[var(--public-divider)] py-2 pl-5 pr-2 sm:pl-6">
          <h2 id={titleId} tabIndex={-1} className="min-w-0 flex-1 text-lg font-bold leading-snug focus:outline-none">{title}</h2>
          {mode === "otp" && state.pending?.holdExpiresAt ? (
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums ${holdSeconds <= 60 ? "bg-[var(--public-danger-soft)] text-[var(--public-danger)]" : "bg-[var(--public-warning-soft)] text-[var(--public-warning)]"}`}>
              <span className="sr-only">Giữ khung giờ còn </span>
              {formatCountdown(holdSeconds)}
            </span>
          ) : null}
          <button type="button" onClick={() => void requestClose()} aria-label="Đóng" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--public-muted)] hover:bg-[var(--public-surface-muted)] hover:text-[var(--public-ink)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
          {mode === "confirm" ? <ConfirmPanel flow={flow} /> : null}
          {mode === "otp" ? <OtpPanel flow={flow} leaving={leaving} onStay={() => setLeaving(false)} /> : null}
          {mode === "result" ? <ResultPanel flow={flow} /> : null}
        </div>
      </div>
    </div>
  );
}
