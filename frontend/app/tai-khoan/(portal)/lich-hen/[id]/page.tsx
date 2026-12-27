"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, CheckCircle2, ClipboardList, MapPin, Package, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { AppointmentReviewCard } from "@/components/patient/appointment-review-card";
import { CancelAppointment } from "@/components/patient/cancel-appointment";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { PATHS, RelatedLinks, VisitTodos } from "@/components/patient/related-links";
import { RescheduleDialog } from "@/components/patient/reschedule-dialog";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { usePatientAppointment } from "@/features/portal/hooks";
import { cancelState, isOverdueAppointment, rescheduleState } from "@/lib/appointment-time";
import { formatVietnamDateTime } from "@/lib/date";
import { formatMoney, formatWeekdayDate } from "@/lib/format";
import { patientInsuranceText } from "@/lib/health-insurance";
import type { AppointmentGuide, PatientAppointment } from "@/lib/patient-portal-types";
import { appointmentStatusDisplay } from "@/lib/patient-status";

const CARD = "rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5";
const PRIMARY = "public-button-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold";

const rebookHref = (item: PatientAppointment) => {
  const params = new URLSearchParams({ departmentId: item.department.id, doctorId: item.doctor.id });
  if (item.package) params.set("packageId", item.package.id);
  return `/dat-lich?${params.toString()}`;
};

/** Nút chính của trạng thái đang xem; loại nút và chữ do máy chủ quyết định. */
function MainAction({ item, action }: { item: PatientAppointment; action: NonNullable<AppointmentGuide["action"]> }) {
  if (action.kind === "VISIT_CODE") return <VisitCodeButton visit={item} counter="reception" label={action.label} primary className="w-full" />;
  const href =
    action.kind === "REBOOK"
      ? rebookHref(item)
      : `${PATHS[action.kind.toLowerCase() as keyof typeof PATHS]}${action.targetId}`;
  return <Link href={href} className={PRIMARY}>{action.label}</Link>;
}

function Row({ icon: Icon, label, children }: { icon: typeof MapPin; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-[var(--public-divider)] py-3 last:border-b-0 last:pb-0">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-xs text-[var(--public-muted)]">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-semibold">{children}</dd>
      </div>
    </div>
  );
}

function Progress({ progress }: { progress: NonNullable<AppointmentGuide["progress"]> }) {
  return (
    <ol className="mt-5 grid grid-cols-5 gap-1" aria-label="Tiến trình lịch hẹn">
      {progress.steps.map((step, index) => {
        const reached = index <= progress.current;
        return (
          <li key={step} aria-current={index === progress.current ? "step" : undefined} className={`border-t-4 pt-2 text-xs ${reached ? "border-[var(--public-primary)] font-semibold text-[var(--public-primary)]" : "border-[var(--public-border)] text-[var(--public-muted)]"}`}>
            {step}
          </li>
        );
      })}
    </ol>
  );
}

export default function AppointmentDetailPage() {
  const id = String(useParams<{ id: string }>().id || "");
  const query = usePatientAppointment(id);
  // Giữ mã lịch đang đổi: đổi xong chuyển sang trang lịch mới thì hộp thoại tự đóng.
  const [rescheduling, setRescheduling] = useState("");
  if (query.isLoading) return <PatientPageLoading label="Đang tải chi tiết lịch hẹn..." />;
  if (query.isError || !query.data) return <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tìm thấy lịch hẹn."} onRetry={() => query.refetch()} />;
  const item = query.data;
  const { guide } = item;
  const status = appointmentStatusDisplay(item.status, isOverdueAppointment(item));
  const waiting = guide?.phase === "WAITING";
  const done = guide?.phase === "DONE";
  // Đã có hóa đơn thì số tiền thật nằm ở "Hồ sơ lần khám"; lịch không còn hiệu lực thì không nói chi phí nữa.
  const showEstimate = !item.related?.invoiceId && !done && guide?.phase !== "CLOSED";
  const cancellation = waiting ? cancelState(item) : "none";
  const moving = waiting ? rescheduleState(item) : "none";
  const blocked = [
    moving === "expired" || moving === "used" ? "đổi" : "",
    cancellation === "expired" ? "hủy" : "",
  ].filter(Boolean);
  // Lời nhắc mang thẻ chỉ còn đúng trước khi khám xong; sau đó chỉ nói kết quả đối chiếu.
  const showInsurance = item.hasBHYT && guide?.phase !== "CLOSED" && (!done || item.insuranceStatus === "VERIFIED" || item.insuranceStatus === "REJECTED");
  const showActions = Boolean(guide?.action) || moving === "open" || cancellation === "open" || blocked.length > 0;

  return (
    <div className="space-y-5">
      <Link href="/tai-khoan/lich-hen" className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-bold text-[var(--public-text-soft)] hover:text-[var(--public-primary)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Quay lại lịch hẹn
      </Link>
      <div className={`grid items-start gap-5 ${showActions || showEstimate ? "lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)] lg:grid-rows-[auto_1fr]" : ""}`}>
        <section aria-labelledby="lich-kham" className={CARD}>
          <span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold ${status.style}`}>{status.label}</span>
          <h1 id="lich-kham" className="mt-3 text-2xl font-bold">{item.startTime}–{item.endTime}, {formatWeekdayDate(item.appointmentDate)}</h1>
          <p className="mt-1 text-sm text-[var(--public-muted)]">Mã {item.bookingCode} · khám cho {item.patientName}</p>
          {guide ? <p className="mt-3 break-words text-base">{guide.message}</p> : null}
          {guide?.progress ? <Progress progress={guide.progress} /> : null}
        </section>

        {showActions || showEstimate ? (
          <aside className="grid gap-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {showActions ? (
              <section id="doi-lich" aria-label="Việc có thể làm" className={`${CARD} grid scroll-mt-28 gap-2`}>
                {guide?.action ? <MainAction item={item} action={guide.action} /> : null}
                {moving === "open" && item.reschedule ? (
                  <>
                    <button type="button" onClick={() => setRescheduling(item.id)} className="public-button-secondary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold">
                      <CalendarClock className="h-4 w-4" aria-hidden="true" />
                      Đổi lịch
                    </button>
                    <p className="text-xs text-[var(--public-muted)]">Còn {item.reschedule.remaining} lượt đổi, trước {formatVietnamDateTime(item.reschedule.deadline)}.</p>
                  </>
                ) : null}
                {cancellation === "open" ? <CancelAppointment id={item.id} /> : null}
                {blocked.length ? <p className="text-sm text-[var(--public-text-soft)]">Không tự {blocked.join(", ")} lịch này được nữa. Liên hệ cơ sở khám nếu cần.</p> : null}
              </section>
            ) : null}
            {showEstimate ? (
              <section aria-labelledby="chi-phi" className={CARD}>
                <h2 id="chi-phi" className="text-base font-bold">Chi phí dự kiến</h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">Phí khám</dt><dd className="font-semibold tabular-nums">{formatMoney(item.estimatedPrice)}</dd></div>
                  {item.serviceFee ? <div className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">Phí dịch vụ</dt><dd className="font-semibold tabular-nums">{formatMoney(item.serviceFee)}</dd></div> : null}
                  {item.bhytDiscount ? <div className="flex justify-between gap-3"><dt className="text-[var(--public-muted)]">Hỗ trợ BHYT</dt><dd className="font-semibold tabular-nums">-{formatMoney(item.bhytDiscount)}</dd></div> : null}
                  <div className="flex justify-between gap-3 border-t border-[var(--public-divider)] pt-2"><dt className="font-semibold">Tạm tính</dt><dd className="text-base font-bold tabular-nums text-[var(--public-primary)]">{formatMoney(item.finalAmount)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-[var(--public-muted)]">Số tiền có thể thay đổi theo chỉ định thực tế tại cơ sở khám.</p>
              </section>
            ) : null}
          </aside>
        ) : null}

        <div className="grid gap-5 lg:col-start-1">
          {(item.related?.todos?.length ?? 0) > 1 ? <VisitTodos related={item.related} /> : null}
          <RelatedLinks related={item.related} current="appointment" />
          <section aria-labelledby="thong-tin" className={CARD}>
            <h2 id="thong-tin" className="text-base font-bold">Thông tin khám</h2>
            <dl className="mt-1">
              <Row icon={UserRound} label="Bác sĩ">{item.doctor.title ? `${item.doctor.title} ` : ""}{item.doctor.user.fullName}</Row>
              <Row icon={Stethoscope} label="Chuyên khoa">{item.department.name}</Row>
              {item.package ? <Row icon={Package} label="Gói khám">{item.package.name}</Row> : null}
              {item.facility ? <Row icon={MapPin} label="Nơi khám">{item.facility.name}, {item.facility.address}</Row> : null}
              {showInsurance ? <Row icon={ShieldCheck} label="Thẻ BHYT">{patientInsuranceText(item.insuranceStatus, item.insuranceRejectReason)}</Row> : null}
              {item.reason ? <Row icon={ClipboardList} label="Lý do khám">{item.reason}</Row> : null}
            </dl>
          </section>
          {guide?.preparation.length ? (
            <section aria-labelledby="mang-theo" className={CARD}>
              <h2 id="mang-theo" className="text-base font-bold">Chuẩn bị trước buổi khám</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {guide.preparation.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
                    <span><strong className="block">{entry.title}</strong><span className="text-[var(--public-muted)]">{entry.description}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {done ? <AppointmentReviewCard appointmentId={item.id} /> : null}
        </div>
      </div>
      {moving === "open" && rescheduling === item.id ? <RescheduleDialog appointment={item} onClose={() => setRescheduling("")} /> : null}
    </div>
  );
}
