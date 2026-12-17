import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CalendarPlus, Copy } from "lucide-react";
import { downloadCalendarFile } from "@/features/booking/calendar";
import { copyBookingCode } from "@/features/booking/components/copy-code";
import type { BookingFlow } from "@/features/booking/use-booking-flow";
import { clearStoredChatbotConversation } from "@/lib/chatbot-ui";
import { formatWeekdayDate } from "@/lib/format";
import { patientApiRequest } from "@/lib/patient-portal-api";
import { PATIENT_APPOINTMENTS_PATH, patientSessionQueryKey } from "@/lib/patient-session-client";

// Chỉ hiển thị sau khi máy chủ đã xác nhận lịch: mã lịch không xuất hiện trước đó để không ai tưởng là đã đặt xong.
export function ResultPanel({ flow }: { flow: BookingFlow }) {
  const { verified } = flow.state;
  const queryClient = useQueryClient();
  if (!verified) return null;
  const signedInEmail = flow.patient?.email;
  const email = flow.state.draft.patientEmail.trim().toLowerCase();
  const detailPath = `${PATIENT_APPOINTMENTS_PATH}/${verified.id}`;
  // Có phiên: vào thẳng chi tiết lịch vừa đặt. Không có phiên: đăng nhập (email điền sẵn) rồi vào đúng lịch đó.
  const appointmentHref = (path: string) => signedInEmail
    ? path
    : `/tai-khoan/dang-nhap?next=${encodeURIComponent(path)}${email ? `&email=${encodeURIComponent(email)}` : ""}`;
  const doctorName = [verified.doctor?.title, verified.doctor?.user?.fullName].filter(Boolean).join(" ");
  const facility = verified.facility ? `${verified.facility.name}, ${verified.facility.address}` : "";
  const when = verified.appointmentDate && verified.startTime ? `${verified.startTime.slice(0, 5)}, ${formatWeekdayDate(verified.appointmentDate)}` : "";
  const signOut = async () => {
    await patientApiRequest("/auth/logout", { method: "POST", allowEmpty: true }).catch(() => null);
    clearStoredChatbotConversation();
    queryClient.setQueryData(patientSessionQueryKey, null);
  };

  return (
    <div className="space-y-4" role="status">
      <svg viewBox="0 0 24 24" className="draw-check mx-auto h-12 w-12 text-[var(--public-success)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m8 12.5 2.8 2.8L16 9.5" /></svg>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--public-border)] px-3 py-2">
        <p className="min-w-0">
          <span className="block text-xs text-[var(--public-muted)]">Mã lịch</span>
          <strong className="block break-all font-mono text-lg">{verified.bookingCode}</strong>
        </p>
        <button type="button" onClick={() => void copyBookingCode(verified.bookingCode, (message) => flow.dispatch({ type: "notice", message }))} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--public-border)] px-3 text-sm font-semibold hover:bg-[var(--public-surface-muted)]">
          <Copy className="h-4 w-4" aria-hidden="true" />
          Sao chép
        </button>
      </div>
      <div className="text-sm leading-6">
        {when ? <p className="font-semibold">{when}</p> : null}
        {doctorName || facility ? <p>{[doctorName, facility].filter(Boolean).join(" · ")}</p> : null}
        <p className="mt-1 text-[var(--public-muted)]">Lịch hẹn đã được xác nhận{email ? `. Email xác nhận sẽ gửi tới ${email}` : ""}.</p>
      </div>

      <div className="flex flex-col gap-2">
        <Link href={appointmentHref(detailPath)} replace className="public-button-primary inline-flex min-h-12 items-center justify-center rounded-lg px-4 text-base font-semibold">
          {signedInEmail ? "Xem chi tiết lịch hẹn" : "Đăng nhập để xem lịch hẹn"}
        </Link>
        <Link href={appointmentHref(`${detailPath}#doi-lich`)} replace className="public-button-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold">
          <CalendarClock className="h-4 w-4" aria-hidden="true" />
          Đổi lịch
        </Link>
        <p className="px-1 text-sm text-[var(--public-muted)]">
          Bạn có thể tự đổi lịch khi còn lượt và trong thời hạn. Xem số lượt còn lại ở chi tiết lịch hẹn.
        </p>
        {when ? (
          <button type="button" onClick={() => downloadCalendarFile({ code: verified.bookingCode, date: verified.appointmentDate, startTime: verified.startTime, endTime: verified.endTime, title: doctorName ? `Lịch khám với ${doctorName}` : "Lịch khám", location: facility })} className="public-button-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            Thêm vào lịch
          </button>
        ) : null}
        <button type="button" onClick={flow.actions.startNewBooking} className="min-h-11 text-sm font-semibold text-[var(--public-primary)] underline underline-offset-4">Đặt lịch khác</button>
      </div>

      {signedInEmail ? (
        <p className="text-xs leading-5 text-[var(--public-muted)]">
          Bạn đang đăng nhập bằng {signedInEmail}. Nếu đây không phải thiết bị của bạn, hãy{" "}
          <button type="button" onClick={() => void signOut()} className="font-semibold text-[var(--public-primary)] underline underline-offset-2">đăng xuất</button>.
        </p>
      ) : (
        <p className="text-xs leading-5 text-[var(--public-muted)]">Dùng email đã đặt lịch để đăng nhập bằng mã OTP và quản lý lịch hẹn.</p>
      )}
    </div>
  );
}
