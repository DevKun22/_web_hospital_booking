import Link from "next/link";
import { EntityCard } from "@/components/public/entity-card";
import { doctorBookingAction, doctorDisplayName } from "@/lib/doctor";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getPublicDoctorPath } from "@/lib/public-routes";
import type { ArticleSummary, DoctorProfile, MedicalPackage } from "@/lib/types";

// Bốn loại thẻ của website công khai, cùng một khung EntityCard: ảnh 16:10, một nhãn, tên, một dòng phụ, một dòng nổi bật, một nút.
// Trang chủ và các trang danh mục đều dùng các thẻ này, nên một loại dữ liệu luôn trông như nhau ở mọi nơi.

const timeOf = (value: string) => value.slice(0, 5);
const dateOf = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN") : "");
const SLOT_CHIPS = 2;

export function DoctorEntityCard({ doctor, today }: { doctor: DoctorProfile; today: string }) {
  const reviews = doctor.reviewSummary;
  const todaySlots = doctor.todayAvailableSlots ?? [];
  const slots = todaySlots.length;
  const next = doctor.nextAvailableSlot;
  const action = doctorBookingAction(doctor, today);
  return (
    <EntityCard
      href={getPublicDoctorPath(doctor)}
      title={doctorDisplayName(doctor)}
      image={doctor.user.avatar}
      fallbackName={doctor.user.fullName}
      portrait
      tag={doctor.department.name}
      meta={[reviews?.count ? `★ ${reviews.averageRating.toFixed(1)} (${reviews.count})` : "", doctor.experience ? `${doctor.experience} năm` : ""].filter(Boolean).join(" · ")}
      chips={
        slots ? (
          <>
            {todaySlots.slice(0, SLOT_CHIPS).map((slot) => (
              <Link key={slot.id} href={action.slotHref(today, slot.id)} className="inline-flex min-h-8 items-center rounded-full border border-[var(--public-border)] px-2.5 text-sm font-medium tabular-nums hover:border-[var(--public-primary)] hover:text-[var(--public-primary)]">{timeOf(slot.startTime)}</Link>
            ))}
            {slots > SLOT_CHIPS ? <span className="inline-flex min-h-8 items-center px-1 text-sm text-[var(--public-muted)]">+{slots - SLOT_CHIPS}</span> : null}
          </>
        ) : null
      }
      highlight={
        slots ? null
        : next ? <span className="text-[var(--public-text-soft)]">Gần nhất {timeOf(next.startTime)}, {formatShortDate(next.date)}</span>
        : <span className="font-normal text-[var(--public-muted)]">Phí khám {formatCurrency(doctor.consultationFee)}</span>
      }
      cta={{ label: action.label, href: action.href }}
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
      badges={
        <>
          {item.isPopular ? <span className="rounded-full bg-[var(--public-solid)] px-2.5 py-0.5 text-white shadow">Nổi bật</span> : null}
          {item.isBHYTSupport ? <span className="rounded-full bg-[var(--public-surface)] px-2.5 py-0.5 text-[var(--public-success)] shadow">BHYT</span> : null}
        </>
      }
      tag={item.department?.name}
      meta={[included ? `${included} hạng mục` : "", item.resultTime ? `Có kết quả: ${item.resultTime}` : ""].filter(Boolean).join(" · ")}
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
  const rating = department.reviewSummary?.count ? ` · ★ ${department.reviewSummary.averageRating.toFixed(1)}` : "";
  return (
    <EntityCard
      href={department.slug ? `/chuyen-khoa/${department.slug}` : `/bac-si?departmentId=${department.id}`}
      title={department.name}
      image={department.image}
      meta={counts ? `${counts}${rating}` : keywords.length ? keywords.join(", ") : department.description}
      highlight={department.availableSlotCount ? <span className="text-[var(--public-success)]">Còn giờ trống</span> : keywords.length && counts ? <span className="font-normal text-[var(--public-muted)]">{keywords.join(", ")}</span> : null}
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
      tag={article.category || "Kiến thức sức khỏe"}
      meta={dateOf(article.publishedAt ?? article.reviewedAt)}
      highlight={article.reviewerName ? <span className="font-normal text-[var(--public-success)]">Bác sĩ duyệt</span> : null}
      cta={{ label: "Đọc bài" }}
    />
  );
}
