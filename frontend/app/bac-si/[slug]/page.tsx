import { RatingStar } from "@/components/ui/rating-star";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { DoctorDetailClient, type PublicSlot } from "@/components/public/doctor-detail-client";
import { CatalogHeader } from "@/components/public/catalog-parts";
import { SmartImage } from "@/components/ui/smart-image";
import { formatCurrency } from "@/lib/format";
import { getVietnamDateInput } from "@/lib/date";
import { ServerApiError, serverApiRequest } from "@/lib/server-api";
import { absoluteUrl, buildBreadcrumbJsonLd, buildNoIndexMetadata, buildOpenGraph, cleanText, jsonLdString, truncateText } from "@/lib/seo";
import type { DoctorProfile } from "@/lib/types";

import { BRAND_NAME } from "@/lib/brand";
import { doctorDisplayName } from "@/lib/doctor";
type PageProps = { params: Promise<{ slug: string }> };

import { legacyDoctorSlug } from "@/lib/legacy-doctor-slug";

const getDoctor = cache(async (identifier: string) => serverApiRequest<DoctorProfile>(`/doctors/${identifier}`));

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const doctor = await getDoctor(slug);
    const name = doctorDisplayName(doctor);
    const description = truncateText(cleanText(
      doctor.bio || doctor.specialization,
      `${name} thuộc ${doctor.department.name}. Xem chuyên môn, phí khám và lịch trống để đặt lịch trực tuyến.`,
    ));

    return buildOpenGraph({
      title: `${name} - ${doctor.department.name}`,
      description,
      path: `/bac-si/${doctor.slug || slug}`,
      image: doctor.user.avatar,
    });
  } catch {
    return buildNoIndexMetadata({
      title: "Thông tin bác sĩ",
      description: "Thông tin chuyên môn, phí khám và lịch khám trống của bác sĩ.",
    });
  }
}

export default async function PublicDoctorDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const today = getVietnamDateInput();
  let doctor: DoctorProfile;

  try {
    doctor = await getDoctor(slug);
  } catch (error) {
    if (!(error instanceof ServerApiError && error.status === 404)) throw error;
    // Địa chỉ cũ (tên kèm số thứ tự): tìm bác sĩ theo địa chỉ mới rồi chuyển hướng vĩnh viễn.
    const next = legacyDoctorSlug(slug);
    const moved = next ? await getDoctor(next).catch((fallbackError: unknown) => {
      if (fallbackError instanceof ServerApiError && fallbackError.status === 404) return null;
      throw fallbackError;
    }) : null;
    if (moved) permanentRedirect(`/bac-si/${moved.slug || next}`);
    notFound();
  }

  const canonicalSlug = doctor.slug || slug;
  if (slug !== canonicalSlug) permanentRedirect(`/bac-si/${canonicalSlug}`);
  // Bản lưu tạm của máy chủ web có thể còn trả bác sĩ theo địa chỉ cũ ít phút sau khi đổi: nếu địa chỉ có dạng cũ và địa chỉ mới là cùng một bác sĩ thì chuyển hướng.
  const modern = legacyDoctorSlug(slug);
  if (modern) {
    const moved = await getDoctor(modern).catch(() => null);
    if (moved && moved.id === doctor.id) permanentRedirect(`/bac-si/${moved.slug || modern}`);
  }

  const slots = await serverApiRequest<PublicSlot[]>(`/doctors/${doctor.id}/available-slots`, {
    query: { date: today },
    next: { revalidate: 0 },
  }).catch(() => []);
  const name = doctorDisplayName(doctor);
  const canonicalPath = `/bac-si/${canonicalSlug}`;
  // Khoa và chuyên môn hay trùng nhau ("Khoa nhi" và "nhi"): chỉ nêu chuyên môn khi nó thêm thông tin.
  const specialty = doctor.specialization?.trim();
  const specialtyLine = specialty && !doctor.department.name.toLowerCase().includes(specialty.toLowerCase()) ? `${doctor.department.name} · ${specialty}` : doctor.department.name;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Physician",
    name,
    url: absoluteUrl(canonicalPath),
    image: absoluteUrl(doctor.user.avatar),
    description: cleanText(doctor.bio || doctor.specialization, `${name} thuộc ${doctor.department.name}.`),
    medicalSpecialty: doctor.specialization || doctor.department.name,
    knowsAbout: doctor.expertise?.length ? doctor.expertise : undefined,
    memberOf: doctor.memberships?.length ? doctor.memberships.map((name) => ({ "@type": "Organization", name })) : undefined,
    worksFor: { "@type": "MedicalOrganization", name: BRAND_NAME, url: absoluteUrl("/") },
    aggregateRating: doctor.reviewSummary?.count ? {
      "@type": "AggregateRating",
      ratingValue: doctor.reviewSummary.averageRating,
      reviewCount: doctor.reviewSummary.count,
      bestRating: 5,
      worstRating: 1,
    } : undefined,
  };
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Trang chủ", path: "/" },
    { name: "Bác sĩ", path: "/bac-si" },
    { name, path: canonicalPath },
  ]);

  return (
    <main className="min-h-screen bg-[var(--public-canvas)] text-[var(--public-ink)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbJsonLd) }} />
      <CatalogHeader brand current={name} title={name} trail={[{ label: "Bác sĩ", href: "/bac-si" }]}>
        <div className="flex flex-wrap items-center gap-3">
          {doctor.user.avatar ? <SmartImage src={doctor.user.avatar} alt="" width={64} height={64} widths={[64, 128, 192]} sizes="64px" decoding="async" fetchPriority="high" className="h-16 w-16 shrink-0 rounded-full border-2 border-white/60 object-cover object-top" /> : null}
          <div className="flex flex-wrap gap-2 text-sm font-medium">
            <span className="rounded-full border border-white/50 px-3 py-1">{specialtyLine}</span>
            {doctor.experience ? <span className="rounded-full border border-white/50 px-3 py-1">{doctor.experience} năm kinh nghiệm</span> : null}
            {doctor.reviewSummary?.count ? <span className="rounded-full border border-white/50 px-3 py-1"><RatingStar />{doctor.reviewSummary.averageRating.toFixed(1)} ({doctor.reviewSummary.count})</span> : null}
            <span className="rounded-full border border-white/50 px-3 py-1">Phí khám {formatCurrency(doctor.consultationFee)}</span>
          </div>
        </div>
      </CatalogHeader>
      <section className="ui-container py-5 sm:py-7">
        <DoctorDetailClient doctor={doctor} initialDate={today} initialSlots={slots} />
      </section>
    </main>
  );
}
