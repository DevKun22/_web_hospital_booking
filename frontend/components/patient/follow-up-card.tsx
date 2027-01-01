import Link from "next/link";
import { CalendarCheck2, CalendarClock } from "lucide-react";
import { todayInVietnam } from "@/features/booking/model";
import { followUpHref } from "@/features/booking/prefill";
import { formatShortDate, formatWeekdayDate } from "@/lib/format";
import type { FollowUpOffer } from "@/lib/patient-portal-types";

// Lời hẹn tái khám của bác sĩ: ngày hẹn, lời dặn và nút đặt lịch đã điền sẵn bác sĩ, người khám và ngày.
export function FollowUpCard({ offer }: { offer: FollowUpOffer }) {
  const Icon = offer.appointment ? CalendarCheck2 : CalendarClock;
  return (
    <section aria-labelledby="tai-kham" className="rounded-xl border border-[var(--public-primary)] bg-[var(--public-primary-soft)] p-5">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--public-primary)]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="tai-kham" className="text-base font-bold">Hẹn tái khám {formatWeekdayDate(offer.date)}</h2>
          <p className="mt-0.5 text-sm text-[var(--public-text-soft)]">{offer.doctor.fullName} hẹn {offer.patientName}</p>
          {offer.note ? <p className="mt-2 whitespace-pre-line break-words text-sm">{offer.note}</p> : null}
        </div>
      </div>
      {offer.appointment ? (
        <Link href={`/tai-khoan/lich-hen/${offer.appointment.id}`} className="public-button-secondary mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg px-5 text-sm font-semibold sm:w-auto">
          Xem lịch tái khám {offer.appointment.startTime}, {formatShortDate(offer.appointment.date)}
        </Link>
      ) : offer.canBook ? (
        <Link href={followUpHref(offer, todayInVietnam())} className="public-button-primary mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg px-5 text-sm font-semibold sm:w-auto">
          Đặt lịch tái khám
        </Link>
      ) : null}
    </section>
  );
}
