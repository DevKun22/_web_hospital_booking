import Link from "next/link";
import { ArrowRight, UserRound } from "lucide-react";
import { SmartImage } from "@/components/ui/smart-image";
import { doctorBookingAction, doctorDisplayName } from "@/lib/doctor";
import { getPublicDoctorPath } from "@/lib/public-routes";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getVietnamDateInput } from "@/lib/date";
import type { DoctorProfile, HomePageSectionConfig } from "@/lib/types";
import { HomeSectionHeading, Skeleton } from "./home-parts";
import styles from "./home-sections.module.css";

function HomeDoctorCard({ doctor, today }: { doctor: DoctorProfile; today: string }) {
  const name = doctorDisplayName(doctor);
  const action = doctorBookingAction(doctor, today);
  const todaySlots = doctor.todayAvailableSlots ?? [];
  const next = doctor.nextAvailableSlot;
  const date = todaySlots.length ? today : next?.date.slice(0, 10);
  const slots = todaySlots.length ? todaySlots.slice(0, 3) : next ? [next] : [];
  return <article className={styles.doctorCard}>
    <Link prefetch={false} href={getPublicDoctorPath(doctor)} className={styles.portrait} aria-label={`Xem hồ sơ ${name}`}>
      {doctor.user.avatar ? <SmartImage src={doctor.user.avatar} widths={[160, 320, 640]}
        sizes="(max-width: 639px) 90vw, (max-width: 1023px) 45vw, 30vw" alt="" width={480} height={320} />
        : <UserRound aria-hidden="true" strokeWidth={1} />}
    </Link>
    <div className={styles.cardBody}>
      <p className={styles.kicker}>{doctor.department.name}</p>
      <h3><Link href={getPublicDoctorPath(doctor)}>{name}</Link></h3>
      <p className={styles.muted}>{doctor.specialization || (doctor.experience ? `${doctor.experience} năm kinh nghiệm` : doctor.department.name)}</p>
      {doctor.reviewSummary?.count ? <p className={styles.doctorReviews}>{doctor.reviewSummary.averageRating.toFixed(1)}/5 · {doctor.reviewSummary.count} đánh giá</p> : null}
      <div className={styles.priceRow}><span>Phí khám dự kiến</span><strong>{formatCurrency(doctor.consultationFee)}</strong></div>
      <div className={styles.slotBox}>
        <p>{slots.length && date ? `Giờ gợi ý · ${formatShortDate(date)}` : "Chưa có giờ gợi ý"}</p>
        <div className={styles.times}>
          {slots.map(slot => <Link key={slot.id} prefetch={false} href={action.slotHref(date!, slot.id)}
            aria-label={`Đặt giờ ${slot.startTime.slice(0, 5)} ngày ${formatShortDate(date!)} với ${name}`}>{slot.startTime.slice(0, 5)}</Link>)}
          <Link prefetch={false} href={getPublicDoctorPath(doctor)} aria-label={`Xem thêm lịch của ${name}`}>Xem thêm</Link>
        </div>
      </div>
      <Link prefetch={false} href={action.base} className={styles.action} aria-label={`Đặt lịch khám với ${name}`}>Đặt lịch khám<ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
  </article>;
}

export function DoctorsSection({ doctors, config, loading }: { doctors: DoctorProfile[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !doctors.length) return null;
  const today = getVietnamDateInput();
  return <section id="bac-si" aria-labelledby="doctors-title" className={`${styles.section} ${styles.canvas}`}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="doctors-title" eyebrow={config?.eyebrow}
        title={config?.title || "Bác sĩ đồng hành cùng bạn"} description={config?.description || "Chọn bác sĩ phù hợp, xem hồ sơ và giờ khám."}
        href="/bac-si" linkLabel="Tất cả bác sĩ" />
      {loading ? <Skeleton /> : <ul className={styles.doctorGrid}>{doctors.map(doctor => <li key={doctor.id}><HomeDoctorCard doctor={doctor} today={today} /></li>)}</ul>}
    </div>
  </section>;
}
