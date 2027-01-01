import { useState } from "react";
import { Info, Loader2 } from "lucide-react";
import { TermsConsent } from "@/components/public/terms-consent";
import { VisitCost } from "@/components/public/visit-cost";
import { useBookingSummaryData } from "@/features/booking/components/booking-summary";
import { DialogError } from "@/features/booking/components/dialog-error";
import type { BookingFlow } from "@/features/booking/use-booking-flow";
import { PROJECT_BOOKING_NOTICE } from "@/lib/brand";
import { doctorDisplayName } from "@/lib/doctor";

// Xem lại trước khi giữ khung giờ: sai email thì mã gửi nhầm chỗ, nên email được nêu riêng và sửa được ngay.
export function ConfirmPanel({ flow }: { flow: BookingFlow }) {
  const { state, dispatch, actions, termsRequired, skipsOtp } = flow;
  const { draft, submitting } = state;
  const { department, doctor, pack, when, seat, cost } = useBookingSummaryData(flow);
  const [triedWithoutTerms, setTriedWithoutTerms] = useState(false);
  const termsInvalid = termsRequired && triedWithoutTerms && !draft.termsAccepted;

  const confirm = () => {
    if (termsRequired && !draft.termsAccepted) {
      setTriedWithoutTerms(true);
      document.getElementById("booking-terms")?.focus();
      return;
    }
    void actions.submitDetails();
  };

  const rows: [string, string][] = [
    ["Người khám", draft.patientName.trim()],
    ["Bác sĩ", doctor ? doctorDisplayName(doctor) : ""],
    ["Dịch vụ", [state.selection.followUpRecordId ? "Tái khám" : "", department?.name, pack?.name].filter(Boolean).join(" · ")],
    ["Thời gian", when],
    ["Số thứ tự", seat],
    ["Nơi khám", state.slot?.facility?.name ?? ""],
  ];

  return (
    <div className="space-y-4">
      <dl className="divide-y divide-[var(--public-divider)] text-sm">
        {rows.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="shrink-0 text-[var(--public-muted)]">{label}</dt>
            <dd className="min-w-0 break-words text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {cost ? <div className="border-t border-[var(--public-divider)] pt-3"><VisitCost {...cost} /></div> : null}

      <div className="flex items-center justify-between gap-3 rounded-lg bg-[var(--public-surface-muted)] px-3 py-1.5 text-sm">
        <p className="min-w-0 py-1.5">
          <span className="block text-[var(--public-muted)]">{skipsOtp ? "Xác nhận gửi tới" : "Mã OTP gửi tới"}</span>
          <strong className="block break-all">{draft.patientEmail.trim()}</strong>
        </p>
        <button type="button" onClick={actions.editEmail} disabled={submitting} className="min-h-11 shrink-0 px-2 font-semibold text-[var(--public-primary)] underline underline-offset-4">Sửa email</button>
      </div>

      {termsRequired ? <TermsConsent checked={draft.termsAccepted} onChange={(termsAccepted) => dispatch({ type: "draft_changed", patch: { termsAccepted } })} invalid={termsInvalid} inputId="booking-terms" /> : null}
      <DialogError message={state.error || (termsInvalid ? "Bạn cần đồng ý điều khoản sử dụng trước khi tiếp tục." : "")} />

      <p className="flex items-start gap-2 rounded-lg bg-[var(--public-warning-soft)] px-3 py-2.5 text-sm text-[var(--public-warning)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {PROJECT_BOOKING_NOTICE}
      </p>

      <div className="flex flex-col gap-2">
        <button type="button" onClick={confirm} disabled={submitting} aria-busy={submitting} className="public-button-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-base font-semibold">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {skipsOtp ? "Đặt lịch" : "Gửi mã OTP"}
        </button>
        <button type="button" onClick={actions.closeReview} disabled={submitting} className="public-button-secondary min-h-11 rounded-lg px-4 text-sm font-semibold">Quay lại chỉnh sửa</button>
      </div>
    </div>
  );
}
