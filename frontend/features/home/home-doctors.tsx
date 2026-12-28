import Link from "next/link";
import { RatingStar } from "@/components/ui/rating-star";
import { SmartImage } from "@/components/ui/smart-image";
import { doctorBookingAction, doctorDisplayName, doctorInitial } from "@/lib/doctor";
import { getPublicDoctorPath } from "@/lib/public-routes";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getVietnamDateInput } from "@/lib/date";
import type { DoctorProfile, HomePageSectionConfig } from "@/lib/types";
import { HomeSectionHeading, Skeleton } from "./home-parts";
import styles from "./home-sections.module.css";

// Thẻ gọn: ai, phí bao nhiêu, còn giờ nào. Bấm giờ là sang đặt lịch, bấm tên là xem hồ sơ.
function HomeDoctorCard({ doctor, today }: { doctor: DoctorProfile; today: string }) {
  const name = doctorDisplayName(doctor);
  const profile = getPublicDoctorPath(doctor);
  const action = doctorBookingAction(doctor, today);
  const todaySlots = doctor.todayAvailableSlots ?? [];
  const next = doctor.nextAvailableSlot;
  const date = todaySlots.length ? today : next?.date.slice(0, 10);
  const slots = todaySlots.length ? todaySlots.slice(0, 3) : next ? [next] : [];
  return <article className={`${styles.card} ${styles.doctorCard}`}>
    <div className={styles.doctorHead}>
      <span className={styles.avatar} aria-hidden="true">
        {doctor.user.avatar ? <SmartImage src={doctor.user.avatar} widths={[64, 160]} sizes="56px" alt="" width={56} height={56} /> : doctorInitial(doctor.user.fullName)}
      </span>
      <div>
        <h3><Link href={profile}>{name}</Link></h3>
        <p className={styles.muted}>{[doctor.department.name, doctor.experience ? `${doctor.experience} năm kinh nghiệm` : ""].filter(Boolean).join(" · ")}</p>
        {doctor.reviewSummary?.count ? <p className={styles.muted}><RatingStar className="mr-1 inline h-4 w-4 -translate-y-0.5" /><b className={styles.score}>{doctor.reviewSummary.averageRating.toFixed(1).replace(".", ",")}</b><span className="sr-only"> trên 5 sao</span> ({doctor.reviewSummary.count} đánh giá)</p> : null}
      </div>
    </div>
    <p className={styles.priceRow}><span>Phí khám</span><strong>{formatCurrency(doctor.consultationFee)}</strong></p>
    <p className={styles.muted}>{!slots.length || !date ? "Chưa có giờ trống sắp tới" : date === today ? "Còn giờ hôm nay" : `Giờ trống gần nhất · ${formatShortDate(date)}`}</p>
    <div className={styles.times}>
      {slots.map(slot => <Link key={slot.id} prefetch={false} href={action.slotHref(date!, slot.id)}
        aria-label={`Đặt giờ ${slot.startTime.slice(0, 5)} ngày ${formatShortDate(date!)} với ${name}`}>{slot.startTime.slice(0, 5)}</Link>)}
      <Link prefetch={false} href={profile} aria-label={`${slots.length ? "Giờ khác" : "Xem lịch khám"} của ${name}`}>{slots.length ? "Giờ khác" : "Xem lịch khám"}</Link>
    </div>
  </article>;
}

export function DoctorsSection({ doctors, config, loading }: { doctors: DoctorProfile[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !doctors.length) return null;
  const today = getVietnamDateInput();
  return <section id="bac-si" aria-labelledby="doctors-title" className={`${styles.section} ${styles.canvas}`}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="doctors-title" title={config?.title || "Bác sĩ đang nhận lịch"} description={config?.description || "Chọn một giờ để đặt ngay."} href="/bac-si" linkLabel="Tất cả bác sĩ" />
      {loading ? <Skeleton /> : <ul className={styles.cardGrid} data-reveal-group="rise">{doctors.map(doctor => <li key={doctor.id}><HomeDoctorCard doctor={doctor} today={today} /></li>)}</ul>}
    </div>
  </section>;
}
