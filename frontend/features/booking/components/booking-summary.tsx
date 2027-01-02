import Link from "next/link";
import { CircleCheck, Phone } from "lucide-react";
import { formatDayShort } from "@/features/booking/dates";
import type { BookingFlow } from "@/features/booking/use-booking-flow";
import { doctorDisplayName } from "@/lib/doctor";
import { formatCurrency } from "@/lib/format";
import { VisitCost } from "@/components/public/visit-cost";
import { seatLine, slotHours } from "@/lib/slot-seat";
import { SmartImage } from "@/components/ui/smart-image";

// Dữ liệu tóm tắt dùng chung cho phiếu bên phải (máy tính) và dòng tóm tắt ở thanh dưới (điện thoại).
export function useBookingSummaryData(flow: BookingFlow) {
  const { state, catalog, cost } = flow;
  const { selection, draft, slot } = state;
  const department = catalog.departments.find((item) => item.id === selection.departmentId);
  const doctor = catalog.doctors.find((item) => item.id === selection.doctorId);
  const pack = catalog.packages.find((item) => item.id === selection.packageId);
  const when = slot ? `${slotHours(slot)}, ${formatDayShort(slot.date.slice(0, 10))}` : draft.date ? formatDayShort(draft.date) : "";
  return { selection, department, doctor, pack, when, seat: slot ? seatLine(slot) : "", hasTime: Boolean(slot), cost };
}

// Dòng ngắn trên thanh hành động ở điện thoại: giờ đã chọn và giá, hoặc bác sĩ đang chọn.
export function MobileSummaryLine({ flow }: { flow: BookingFlow }) {
  const { doctor, when, seat, hasTime, cost } = useBookingSummaryData(flow);
  if (!doctor && !hasTime) return null;
  return (
    <p className="flex items-center justify-between gap-3">
      <span className="min-w-0 truncate text-[var(--public-text-soft)]">{hasTime ? when : doctor ? doctorDisplayName(doctor) : ""}{seat ? <span className="block truncate text-sm text-[var(--public-primary)]">{seat}</span> : null}</span>
      {cost ? <strong className="shrink-0 tabular-nums text-[var(--public-primary-dark)]">{formatCurrency(cost.total)}</strong> : null}
    </p>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-2.5">
      <dt className="text-xs text-[var(--public-muted)]">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-[var(--public-ink)]">{children}</dd>
    </div>
  );
}

export function BookingSummary({ flow, hotline }: { flow: BookingFlow; hotline: string }) {
  const { selection, department, doctor, pack, when, seat, hasTime, cost } = useBookingSummaryData(flow);
  const { pending, verified } = flow.state;
  const status = verified ? "Đã xác thực" : pending ? "Chờ xác thực OTP" : "Đang chọn";
  const link = "underline underline-offset-2 hover:text-[var(--public-primary)]";
  const unset = <span className="text-[var(--public-muted)]">Chưa chọn</span>;
  // Đủ chuyên khoa, bác sĩ và giờ thì viền xanh đặc; còn thiếu thì viền nét đứt. Đổi bất kỳ mục nào, thẻ được dựng lại để viền nhịp sáng một lần.
  const complete = Boolean(department && doctor && hasTime);
  const signature = [department?.id, doctor?.id, pack?.id, hasTime ? when : ""].filter(Boolean).join("|");

  return (
    <aside aria-label="Tóm tắt lịch hẹn" className="hidden space-y-4 lg:sticky lg:top-28 lg:block lg:self-start">
      <div key={signature} className={`rounded-xl border-2 bg-[var(--public-surface)] p-4 transition-colors ${verified ? "border-[var(--public-success)]" : complete ? "border-[var(--public-primary)]" : "border-dashed border-[var(--public-border)]"} ${signature ? "booking-summary-pulse" : ""} shadow-md`}>
        <div className="flex items-baseline justify-between gap-3 border-b border-[var(--public-divider)] pb-3">
          <h2 className="text-base font-bold text-[var(--public-ink)]">Lịch hẹn của bạn</h2>
          <span className="text-xs font-semibold text-[var(--public-muted)]">{status}</span>
        </div>
        <dl className="divide-y divide-[var(--public-divider)]">
          <Row label="Chuyên khoa">
            {department ? <Link href={department.slug ? `/chuyen-khoa/${department.slug}` : "/chuyen-khoa"} className={link}>{department.name}</Link> : unset}
          </Row>
          <Row label="Bác sĩ">
            {doctor ? (
              <span className="flex items-center gap-2">
                {doctor.user.avatar ? (
                  <SmartImage src={doctor.user.avatar} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--public-primary-soft)] text-xs font-semibold text-[var(--public-primary-dark)]">{doctor.user.fullName.trim().charAt(0)}</span>
                )}
                <Link href={`/bac-si/${encodeURIComponent(doctor.slug || doctor.id)}`} className={link}>{doctorDisplayName(doctor)}</Link>
              </span>
            ) : unset}
          </Row>
          <Row label="Hình thức">
            {selection.serviceMode === "PACKAGE"
              ? pack
                ? <Link href={`/goi-kham/${pack.slug || pack.id}`} className={link}>{pack.name}</Link>
                : "Khám theo gói"
              : selection.serviceMode === "DOCTOR_ONLY"
                ? "Khám theo bác sĩ"
                : unset}
          </Row>
          <Row label="Thời gian">{hasTime ? <span className="inline-flex items-center gap-1.5">{when}<CircleCheck className="h-4 w-4 text-[var(--public-success)]" aria-label="Đã chọn giờ" /></span> : unset}</Row>
          {seat ? <Row label="Chỗ của bạn">{seat}</Row> : null}
          {flow.state.slot?.facility ? <Row label="Nơi khám">{flow.state.slot.facility.name}<span className="mt-0.5 block text-xs font-normal text-[var(--public-muted)]">{flow.state.slot.facility.address}</span></Row> : null}
        </dl>
        <div className="mt-1 border-t border-[var(--public-border)] pt-3">
          {cost ? <VisitCost {...cost} /> : <p className="text-sm text-[var(--public-muted)]">Chi phí hiện sau khi bạn chọn bác sĩ hoặc gói khám.</p>}
        </div>
      </div>

      {hotline ? (
        <a href={`tel:${hotline}`} className="flex items-center gap-3 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-3 text-sm hover:border-[var(--public-primary)]">
          <Phone className="h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
          <span>
            <span className="block text-xs text-[var(--public-muted)]">Cần hỗ trợ đặt lịch</span>
            <strong className="tabular-nums text-[var(--public-ink)]">{hotline}</strong>
          </span>
        </a>
      ) : null}
    </aside>
  );
}
