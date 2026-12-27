"use client";

import { patientInsuranceText } from "@/lib/health-insurance";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CalendarClock, CalendarDays, CheckCircle2, Clock3, CreditCard, MapPin, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { AppointmentReviewCard } from "@/components/patient/appointment-review-card";
import { CancelAppointment } from "@/components/patient/cancel-appointment";
import { RescheduleDialog } from "@/components/patient/reschedule-dialog";
import { RelatedLinks, VisitTodos } from "@/components/patient/related-links";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";

import { formatVietnamDateTime } from "@/lib/date";
import { formatWeekdayDate, formatMoney } from "@/lib/format";

import { cancelState, rescheduleState, isOverdueAppointment } from "@/lib/appointment-time";
import { APPOINTMENT_PROGRESS, appointmentStatusDisplay } from "@/lib/patient-status";
import { usePatientAppointment } from "@/features/portal/hooks";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { appointmentNeedsCode } from "@/lib/visit-code";
export default function AppointmentDetailPage() {
  const id = String(useParams<{ id: string }>().id || "");
  const query = usePatientAppointment(id);
  // Giữ mã lịch đang đổi: đổi xong chuyển sang trang lịch mới thì hộp thoại tự đóng.
  const [rescheduling, setRescheduling] = useState("");
  if (query.isLoading) return <PatientPageLoading label="Đang tải chi tiết lịch hẹn..." />;
  if (query.isError || !query.data) return <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tìm thấy lịch hẹn."} onRetry={() => query.refetch()} />;
  const item = query.data;
  const currentIndex = APPOINTMENT_PROGRESS.indexOf(item.status);
  const isCancelled = item.status.startsWith("CANCELLED") || item.status === "NO_SHOW" || item.status === "RESCHEDULED";
  const overdue = isOverdueAppointment(item);
  const completed = item.status === "COMPLETED";
  // Đã có hóa đơn thì số tiền thật nằm ở "Hồ sơ lần khám", không hiện chi phí dự kiến nữa.
  const showEstimate = !item.related?.invoiceId;
  const cancellation = cancelState(item);
  const moving = rescheduleState(item);
  return <div className="space-y-5">
    <Link href="/tai-khoan/lich-hen" className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-bold text-[var(--public-text-soft)] hover:text-[var(--public-primary)]"><ArrowLeft className="h-4 w-4" /> Quay lại lịch hẹn</Link>
    <section className="rounded-xl border border-[var(--public-border)] bg-white p-5 sm:p-7"><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--public-primary)]">Chi tiết lịch hẹn</p><h1 className="mt-2 text-2xl font-bold">#{item.bookingCode}</h1><p className="mt-2 text-sm text-[var(--public-muted)]">Đặt cho {item.patientName}</p></div><span className={`w-fit rounded-full px-3 py-1.5 text-xs font-bold ${isCancelled ? "bg-red-100 text-[var(--public-danger)]" : overdue ? "bg-amber-100 text-amber-800" : item.status === "COMPLETED" ? "bg-slate-200 text-slate-700" : "bg-[var(--public-success-soft)] text-[var(--public-success)]"}`}>{appointmentStatusDisplay(item.status, overdue).label}</span></div>
      {appointmentNeedsCode(item.status, overdue) ? <VisitCodeButton visit={item} counter="reception" className="mt-4" /> : null}
      {completed ? null : !isCancelled ? <ol className="mt-7 grid gap-2 sm:grid-cols-5" aria-label="Tiến trình lịch hẹn">{APPOINTMENT_PROGRESS.map((status, index) => <li key={status} className={`rounded-xl border p-3 text-xs font-semibold ${index <= currentIndex ? "border-blue-200 bg-blue-50 text-blue-800" : "border-[var(--public-border)] text-[var(--public-muted)]"}`}><CheckCircle2 className={`mb-2 h-4 w-4 ${index <= currentIndex ? "text-[var(--public-primary)]" : "text-slate-300"}`} />{appointmentStatusDisplay(status).label}</li>)}</ol> : <div className="mt-6 rounded-lg border border-[var(--public-danger)] bg-[var(--public-danger-soft)] p-4 text-sm text-[var(--public-danger)]"><strong className="block">Lịch hẹn không còn hiệu lực</strong><span className="mt-1 block">{item.status === "RESCHEDULED" ? "Lịch này đã được đổi sang lịch mới. Xem lịch mới trong mục Lịch hẹn." : item.cancelledReason || appointmentStatusDisplay(item.status).label}</span></div>}
      {overdue ? <p className="mt-5 text-sm text-[var(--public-text-soft)]">Lịch đã qua giờ khám. Nếu bạn đã đến khám, vui lòng liên hệ cơ sở khám để được ghi nhận.</p> : null}
    </section>
    {!isCancelled && !overdue && item.status === "CONFIRMED" ? (
      <section id="doi-lich" aria-labelledby="doi-lich-title" className="scroll-mt-28 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="doi-lich-title" className="text-lg font-bold">Đổi giờ khám</h2>
            {moving === "open" && item.reschedule ? (
              <p className="mt-1 text-sm text-[var(--public-text-soft)]">
                Còn {item.reschedule.remaining} lượt đổi lịch. Bạn có thể đổi trước {formatVietnamDateTime(item.reschedule.deadline)}.
              </p>
            ) : (
              <p className="mt-1 text-sm text-[var(--public-text-soft)]">
                {moving === "used" ? "Lịch này đã hết lượt tự đổi." : moving === "expired" ? "Đã quá hạn tự đổi lịch này." : "Lịch này chưa hỗ trợ tự đổi trực tuyến."} Liên hệ cơ sở khám nếu cần hỗ trợ.
              </p>
            )}
          </div>
          {moving === "open" ? (
            <button type="button" onClick={() => setRescheduling(item.id)} className="public-button-primary inline-flex min-h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold">
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              Đổi lịch
            </button>
          ) : null}
        </div>
      </section>
    ) : null}
    <VisitTodos related={item.related} />
    <RelatedLinks related={item.related} current="appointment" />
    <div className={`grid gap-5 ${showEstimate ? "xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]" : ""}`}><section className="rounded-xl border border-[var(--public-border)] bg-white p-5 sm:p-6"><h2 className="text-xl font-bold">{completed ? "Thông tin lần khám" : "Thông tin tiếp nhận"}</h2><div className="mt-5 grid gap-3 sm:grid-cols-2">{[
      { icon: CalendarDays, label: "Ngày khám", value: formatWeekdayDate(item.appointmentDate) },
      { icon: Clock3, label: "Khung giờ", value: `${item.startTime}–${item.endTime}` },
      { icon: UserRound, label: "Bác sĩ", value: `${item.doctor.title ? `${item.doctor.title} ` : ""}${item.doctor.user.fullName}` },
      { icon: Stethoscope, label: "Chuyên khoa", value: item.department.name },
      ...(item.facility ? [{ icon: MapPin, label: "Nơi khám", value: `${item.facility.name}, ${item.facility.address}` }] : []),
      ...(item.hasBHYT ? [{ icon: ShieldCheck, label: "BHYT", value: patientInsuranceText(item.insuranceStatus, item.insuranceRejectReason) }] : []),
    ].map((row) => <div key={row.label} className="flex items-start gap-3 rounded-lg bg-[var(--public-surface-muted)] p-4"><row.icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--public-primary)]" /><div><span className="text-xs text-[var(--public-muted)]">{row.label}</span><strong className="mt-1 block text-sm">{row.value}</strong></div></div>)}</div>{item.package ? <div className="mt-4 rounded-lg border border-[var(--public-border)] p-4"><span className="text-xs text-[var(--public-muted)]">Gói khám đã chọn</span><strong className="mt-1 block">{item.package.name}</strong></div> : null}{item.reason ? <div className="mt-4"><h3 className="text-sm font-bold">Lý do khám</h3><p className="mt-2 rounded-lg bg-[var(--public-surface-muted)] p-4 text-sm leading-6 text-[var(--public-text-soft)]">{item.reason}</p></div> : null}</section>
      {showEstimate ? <aside className="h-fit rounded-xl border border-[var(--public-border)] bg-white p-5 sm:p-6"><div className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-[var(--public-primary)]" /><h2 className="text-lg font-bold">Chi phí dự kiến</h2></div><dl className="mt-5 space-y-3 text-sm"><div className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">Phí khám/dịch vụ</dt><dd className="font-semibold tabular-nums">{formatMoney(item.estimatedPrice)}</dd></div>{(item.serviceFee ?? 0) > 0 ? <div className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">Phí dịch vụ</dt><dd className="font-semibold tabular-nums">{formatMoney(item.serviceFee)}</dd></div> : null}{(item.bhytDiscount ?? 0) > 0 ? <div className="flex justify-between gap-3 text-[var(--public-success)]"><dt>Giảm trừ BHYT</dt><dd className="font-semibold tabular-nums">−{formatMoney(item.bhytDiscount)}</dd></div> : null}<div className="flex justify-between gap-3 border-t border-[var(--public-divider)] pt-4 text-base"><dt className="font-bold">Tạm tính</dt><dd className="font-bold tabular-nums text-[var(--public-primary-dark)]">{formatMoney(item.finalAmount)}</dd></div></dl><p className="mt-4 text-xs leading-5 text-[var(--public-muted)]">Chi phí cuối cùng được xác nhận trên hóa đơn sau khi hoàn tất dịch vụ.</p></aside> : null}
    </div>
    {moving === "open" && rescheduling === item.id ? <RescheduleDialog appointment={item} onClose={() => setRescheduling("")} /> : null}
    {cancellation === "open" ? <CancelAppointment id={item.id} /> : null}
    {cancellation === "expired" ? <p className="rounded-lg bg-[var(--public-surface-muted)] p-4 text-sm text-[var(--public-text-soft)]">Đã quá hạn tự hủy lịch này. Liên hệ cơ sở khám nếu bạn không đến được.</p> : null}
    {completed ? <AppointmentReviewCard appointmentId={item.id} /> : null}
  </div>;
}
