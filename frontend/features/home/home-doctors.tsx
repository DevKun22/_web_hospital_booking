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
  const slots = todaySlots.length ? todaySlots.slice(0, 2) : next ? [next] : [];
  return <article className={styles.doctorCard}>
    <div className={styles.portrait}>
      {doctor.user.avatar ? <SmartImage src={doctor.user.avatar} widths={[160, 320, 640]}
        sizes="(max-width: 639px) 82px, (max-width: 1023px) 45vw, 30vw" alt="" width={320} height={210} />
        : <UserRound aria-hidden="true" strokeWidth={1} />}
      <span>{doctor.department.name}</span>
    </div>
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
          <Link prefetch={false} href={getPublicDoctorPath(doctor)} aria-label={`Xem lịch của ${name}`}>Xem lịch</Link>
        </div>
      </div>
      <Link href={getPublicDoctorPath(doctor)} className={styles.profileLink}>Xem hồ sơ bác sĩ<ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
  </article>;
}

export function DoctorsSection({ doctors, config, loading }: { doctors: DoctorProfile[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !doctors.length) return null;
  const today = getVietnamDateInput();
  return <section id="bac-si" aria-labelledby="doctors-title" className={`${styles.section} ${styles.canvas}`}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="doctors-title" eyebrow={config?.eyebrow || "Đội ngũ bác sĩ"}
        title={config?.title || "Chọn bác sĩ cho buổi khám"} description={config?.description || "Chuyên môn, phí khám và giờ gợi ý trong cùng một thẻ."}
        href="/bac-si" linkLabel="Tất cả bác sĩ" />
      {loading ? <Skeleton /> : <ul className={styles.doctorGrid}>{doctors.map(doctor => <li key={doctor.id}><HomeDoctorCard doctor={doctor} today={today} /></li>)}</ul>}
    </div>
  </section>;
}
