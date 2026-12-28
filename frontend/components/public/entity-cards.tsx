import Link from "next/link";
import { TopicMark } from "@/components/public/topic-mark";
import { RatingStar } from "@/components/ui/rating-star";
import { Clock, ShieldCheck } from "lucide-react";
import { EntityCard } from "@/components/public/entity-card";
import { doctorBookingAction, doctorDisplayName } from "@/lib/doctor";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getPublicDoctorPath } from "@/lib/public-routes";
import type { ArticleSummary, DoctorProfile, MedicalPackage } from "@/lib/types";

// Bốn loại thẻ của website công khai, cùng một khung EntityCard: ảnh 16:10, một nhãn, tên, một dòng phụ, một dòng nổi bật, một nút.
// Trang chủ và các trang danh mục đều dùng các thẻ này, nên một loại dữ liệu luôn trông như nhau ở mọi nơi.

const timeOf = (value: string) => value.slice(0, 5);
const dateOf = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "");
const SLOT_CHIPS = 3;
const SLOT_CHIP = "inline-flex min-h-11 min-w-max grow items-center justify-center whitespace-nowrap rounded-full border border-[var(--public-success)] px-2.5 text-xs font-medium tabular-nums text-[var(--public-success)] hover:bg-[var(--public-success-soft)]";

// Màu theo ý nghĩa, dùng chung mọi thẻ: xanh lá là sẵn sàng, vàng cam là sao và nổi bật, xanh dương là thông tin, xám là không có.
const Rating = ({ value, count, extra }: { value: number; count: number; extra?: string }) => (
  <>
    <RatingStar />
    <b className="font-semibold text-[var(--public-ink)]">{value.toFixed(1)}</b>
    <span className="sr-only"> sao</span> ({count}){extra ? ` · ${extra}` : ""}
  </>
);
const Ready = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 text-[var(--public-success)]"><span className="h-2 w-2 shrink-0 rounded-full bg-[var(--public-success)]" aria-hidden="true" />{children}</span>
);
const Nothing = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 font-normal text-[var(--public-muted)]"><span className="h-2 w-2 shrink-0 rounded-full bg-[var(--public-border)]" aria-hidden="true" />{children}</span>
);

export function DoctorEntityCard({ doctor, today }: { doctor: DoctorProfile; today: string }) {
  const reviews = doctor.reviewSummary;
  const todaySlots = doctor.todayAvailableSlots ?? [];
  const slots = todaySlots.length;
  const next = doctor.nextAvailableSlot;
  const action = doctorBookingAction(doctor, today);
  const profileHref = getPublicDoctorPath(doctor);
  return (
    <EntityCard
      href={profileHref}
      title={doctorDisplayName(doctor)}
      image={doctor.user.avatar}
      fallbackName={doctor.user.fullName}
      portrait
      tag={doctor.department.name}
      meta={
        reviews?.count ? <Rating value={reviews.averageRating} count={reviews.count} extra={doctor.experience ? `${doctor.experience} năm` : undefined} />
        : doctor.experience ? `${doctor.experience} năm kinh nghiệm` : null
      }
      chips={slots || next ? <span className="flex w-full flex-wrap gap-1.5">{
        slots ? (
          <>
            {todaySlots.slice(0, SLOT_CHIPS).map((slot) => (
              <Link key={slot.id} href={action.slotHref(today, slot.id)} aria-label={`Đặt giờ ${timeOf(slot.startTime)} ngày ${formatShortDate(today)} với ${doctorDisplayName(doctor)}`} className={SLOT_CHIP}>{timeOf(slot.startTime)}</Link>
            ))}
          </>
        ) : next ? (
          <Link href={next.id ? action.slotHref(next.date.slice(0, 10), next.id) : action.href} aria-label={`Đặt giờ ${timeOf(next.startTime)} ngày ${formatShortDate(next.date)}`} className={SLOT_CHIP}>{timeOf(next.startTime)}</Link>
        ) : null
      }<Link href={profileHref} aria-label={`Xem thêm lịch của ${doctorDisplayName(doctor)}`} className={SLOT_CHIP}>Xem thêm</Link></span> : null}
      highlight={
        slots ? <Ready>Giờ gợi ý hôm nay</Ready>
        : next ? <span className="inline-flex items-center gap-1.5 text-[var(--public-info)]"><Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Gần nhất ngày {formatShortDate(next.date)}</span>
        : <Nothing>Chưa có giờ gợi ý hôm nay</Nothing>
      }
      cta={slots || next ? { label: action.label, href: action.href } : { label: "Xem hồ sơ" }}
    />
  );
}

export function PackageEntityCard({ item }: { item: MedicalPackage }) {
  const included = (item.items || []).filter((entry) => entry.included).length;
  return (
    <EntityCard
      href={`/goi-kham/${item.slug || item.id}`}
      title={item.name}
      image={item.image}
      fallback={<TopicMark kind="package" topic={item.department?.name} iconClassName="h-12 w-12" />}
      badges={
        <>
          {item.isPopular ? <span className="rounded-full bg-[var(--public-warning-soft)] px-2.5 py-0.5 text-[var(--public-warning)] shadow-sm">Nổi bật</span> : null}
          {item.isBHYTSupport ? <span className="rounded-full bg-[var(--public-success-soft)] px-2.5 py-0.5 text-[var(--public-success)] shadow-sm">BHYT</span> : null}
        </>
      }
      tag={item.department?.name}
      meta={[included ? `${included} hạng mục` : "", item.resultTime ? `Có kết quả: ${item.resultTime}` : ""].filter(Boolean).join(" · ")}
      metaLines={2}
      highlight={<span className="text-[var(--public-primary-dark)]">{formatCurrency(item.finalPrice)}</span>}
      cta={{ label: "Xem gói" }}
    />
  );
}

type DepartmentLike = {
  id: string;
  name: string;
  slug: string | null;
  image: string | null;
  description?: string | null;
  symptomKeywords?: string[];
  doctorCount?: number;
  packageCount?: number;
  availableSlotCount?: number;
  reviewSummary?: { count: number; averageRating: number };
};

export function DepartmentEntityCard({ department }: { department: DepartmentLike }) {
  const keywords = (department.symptomKeywords || []).filter(Boolean).slice(0, 3);
  const counts = [department.doctorCount ? `${department.doctorCount} bác sĩ` : "", department.packageCount ? `${department.packageCount} gói khám` : ""].filter(Boolean).join(" · ");
  return (
    <EntityCard
      compact
      href={department.slug ? `/chuyen-khoa/${department.slug}` : `/bac-si?departmentId=${department.id}`}
      title={department.name}
      image={department.image}
      meta={counts || (keywords.length ? keywords.join(", ") : department.description)}
      subline={department.reviewSummary?.count ? <Rating value={department.reviewSummary.averageRating} count={department.reviewSummary.count} /> : null}
      highlight={department.availableSlotCount ? <Ready>Còn giờ trống</Ready> : counts ? <Nothing>Chưa có giờ trống</Nothing> : null}
      cta={{ label: "Xem khoa" }}
    />
  );
}

export function ArticleEntityCard({ article }: { article: ArticleSummary }) {
  return (
    <EntityCard
      href={`/kien-thuc/${article.slug}`}
      title={article.title}
      image={article.coverImage}
      fallback={<TopicMark kind="article" topic={article.category} iconClassName="h-12 w-12" />}
      tag={article.category || "Kiến thức sức khỏe"}
      meta={dateOf(article.publishedAt ?? article.reviewedAt)}
      highlight={article.reviewerName ? <span className="inline-flex items-center gap-1.5 font-normal text-[var(--public-success)]"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />Bác sĩ duyệt</span> : null}
      cta={{ label: "Đọc bài" }}
    />
  );
}
