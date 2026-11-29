import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { PublicHomeData } from "@/components/public/public-home-types";
import { safeHref } from "@/lib/safe-href";
import { AskKunBanner } from "@/components/public/ask-kun-banner";
import { HomeCard } from "@/features/home/home-card";
import { doctorBookingAction, doctorDisplayName } from "@/lib/doctor";
import { getVietnamDateInput } from "@/lib/date";
import { getPublicDoctorPath } from "@/lib/public-routes";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { SmartImage } from "@/components/ui/smart-image";
import type { Banner, DoctorProfile, HomePageConfigValue, HomePageSectionConfig, MedicalPackage, PublicFAQ } from "@/lib/types";

// Thông báo chỉ hiện khi đang bật, có nội dung và đang trong khoảng ngày cấu hình (nếu có).
export function isAnnouncementActive(announcement: HomePageConfigValue["announcement"] | undefined, now = Date.now()) {
  if (!announcement?.enabled || !announcement.message.trim()) return false;
  const started = !announcement.startAt || Date.parse(announcement.startAt) <= now;
  const notEnded = !announcement.endAt || Date.parse(announcement.endAt) >= now;
  return started && notEnded;
}

export function Notice({ announcement }: { announcement?: HomePageConfigValue["announcement"] }) {
  if (!announcement || !isAnnouncementActive(announcement)) return null;
  return (
    <div className="border-b border-[var(--public-border)] bg-[var(--public-primary-soft)]">
      <p className="ui-container flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm text-[var(--public-primary-dark)]">
        {announcement.label ? <strong className="font-semibold">{announcement.label}</strong> : null}
        <span>{announcement.message}</span>
        {announcement.ctaLabel ? (
          <Link href={safeHref(announcement.ctaHref)} className="font-semibold underline underline-offset-4">{announcement.ctaLabel}</Link>
        ) : null}
      </p>
    </div>
  );
}

function Band({ id, tone = "plain", labelledBy, children }: { id?: string; tone?: "plain" | "tint" | "blue"; labelledBy?: string; children: ReactNode }) {
  const toneClass = tone === "tint" ? "bg-[var(--public-canvas)]" : tone === "blue" ? "bg-[var(--public-solid)] text-white" : "bg-[var(--public-surface)]";
  return (
    <section id={id} aria-labelledby={labelledBy} className={`scroll-mt-32 ${toneClass}`}>
      <div className="ui-container py-6 sm:py-12">{children}</div>
    </section>
  );
}

// Tiêu đề mục: tên bên trái, liên kết "Xem tất cả" bên phải trên cùng một dòng. Gạch nhấn và mô tả chỉ hiện từ khổ sm (điện thoại cần gọn).
export function SectionTitle({ id, title, description, href, linkLabel, onBlue = false }: { id: string; title: string; description?: string; href?: string; linkLabel?: string; onBlue?: boolean }) {
  return (
    <div data-reveal="up" className="flex items-end justify-between gap-x-4">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-xl font-bold sm:text-2xl">{title}</h2>
        <span aria-hidden="true" className={`mt-2 block h-[3px] w-10 rounded max-sm:hidden ${onBlue ? "bg-white/80" : "bg-[var(--public-care-mint)]"}`} />
        {description ? <p className={`mt-2 hidden text-base sm:block ${onBlue ? "text-white/90" : "text-[var(--public-muted)]"}`}>{description}</p> : null}
      </div>
      {href && linkLabel ? <Link href={href} className={`shrink-0 whitespace-nowrap py-2 text-sm font-semibold underline underline-offset-4 ${onBlue ? "text-white" : "text-[var(--public-primary)]"}`}>{linkLabel}</Link> : null}
    </div>
  );
}

function Skeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, index) => <span key={index} className="skeleton-shimmer block h-40 rounded-xl" />)}
    </div>
  );
}

const timeOf = (value: string) => value.slice(0, 5);

const SLOT_CHIPS = 2;

function HomeDoctorCard({ doctor, today }: { doctor: DoctorProfile; today: string }) {
  const reviews = doctor.reviewSummary;
  const todaySlots = doctor.todayAvailableSlots ?? [];
  const slots = todaySlots.length;
  const next = doctor.nextAvailableSlot;
  const action = doctorBookingAction(doctor, today);
  return (
    <HomeCard
      href={getPublicDoctorPath(doctor)}
      title={doctorDisplayName(doctor)}
      image={doctor.user.avatar}
      fallbackName={doctor.user.fullName}
      portrait
      meta={doctor.department.name}
      subline={[reviews?.count ? `★ ${reviews.averageRating.toFixed(1)} (${reviews.count})` : "", doctor.experience ? `${doctor.experience} năm` : ""].filter(Boolean).join(" · ")}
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

export function DoctorsSection({ doctors, config, loading }: { doctors: DoctorProfile[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !doctors.length) return null;
  const today = getVietnamDateInput();
  return (
    <Band id="doctors" tone="tint" labelledBy="doctors-title">
      <SectionTitle id="doctors-title" title={config?.title || "Bác sĩ đang nhận lịch"} description={config?.description || "Chọn giờ còn trống để đặt lịch ngay."} href="/bac-si" linkLabel="Xem tất cả" />
      <div className="mt-4 sm:mt-6">
        {loading ? <Skeleton /> : <ul data-reveal-group="up" className="m-hscroll sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">{doctors.map((doctor) => <li key={doctor.id}><HomeDoctorCard doctor={doctor} today={today} /></li>)}</ul>}
      </div>
    </Band>
  );
}

export function DepartmentsSection({ departments, config, loading }: { departments: PublicHomeData["departments"]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !departments.length) return null;
  return (
    <Band id="departments" labelledBy="departments-title">
      <SectionTitle id="departments-title" title={config?.title || "Chuyên khoa"} description={config?.description || "Chọn chuyên khoa theo nhu cầu khám của bạn."} href="/chuyen-khoa" linkLabel="Xem tất cả" />
      <div className="mt-4 sm:mt-6">
        {loading ? (
          <Skeleton count={4} />
        ) : (
          <ul data-reveal-group="up" className="m-hscroll sm:grid sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {departments.map((item) => {
              const keywords = (item.symptomKeywords || []).filter(Boolean).slice(0, 3);
              return (
                <li key={item.id}>
                  <HomeCard
                    href={item.slug ? `/chuyen-khoa/${item.slug}` : "/chuyen-khoa"}
                    title={item.name}
                    image={item.image}
                    meta={keywords.length ? keywords.join(", ") : item.description}
                    cta={{ label: "Xem khoa" }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {!loading ? <AskKunBanner /> : null}
      </div>
    </Band>
  );
}

// Gói khám: nền gradient nhạt kèm hai vòng tròn mờ trang trí; gói được đánh dấu "nổi bật" (hoặc gói đầu tiên) là thẻ nổi bật rộng suốt hàng,
// các gói còn lại là thẻ đứng. Chỉ hiện nhãn, giá, hạng mục, thời gian trả kết quả khi gói có dữ liệu đó; không có giá gốc nên không hiện giảm giá.
export function PackagesSection({ packages, config, loading }: { packages: MedicalPackage[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !packages.length) return null;
  return (
    <section id="packages" aria-labelledby="packages-title" className="scroll-mt-32 bg-[linear-gradient(180deg,var(--public-canvas)_0%,var(--public-primary-soft)_100%)]">
      <div className="ui-container py-6 sm:py-14">
        <SectionTitle id="packages-title" title={config?.title || "Gói khám"} description={config?.description || "Chi phí dự kiến được hiển thị trước khi đặt lịch."} href="/goi-kham" linkLabel="Xem tất cả" />
        <div className="mt-4 sm:mt-6">
          {loading ? (
            <Skeleton />
          ) : (
            <ul data-reveal-group="up" className="m-hscroll sm:grid sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {packages.map((item) => {
                const included = (item.items || []).filter((entry) => entry.included).length;
                return (
                  <li key={item.id}>
                    <HomeCard
                      href={`/goi-kham/${item.slug || item.id}`}
                      title={item.name}
                      image={item.image}
                      badges={
                        <>
                          {item.isPopular ? <span className="rounded-full bg-[var(--public-solid)] px-2.5 py-0.5 text-white shadow">Nổi bật</span> : null}
                          {item.isBHYTSupport ? <span className="rounded-full bg-[var(--public-surface)] px-2.5 py-0.5 text-[var(--public-success)] shadow">BHYT</span> : null}
                        </>
                      }
                      meta={[included ? `${included} hạng mục` : "", item.resultTime ? `Có kết quả: ${item.resultTime}` : ""].filter(Boolean).join(" · ")}
                      highlight={<span className="text-[var(--public-primary-dark)]">{formatCurrency(item.finalPrice)}</span>}
                      cta={{ label: "Xem gói" }}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

// Hỏi đáp rút gọn dùng thẻ details nên không cần JavaScript; cùng dữ liệu với trang Hỏi đáp.
// Thông tin liên hệ và nút đặt lịch đã có ở chân trang nên không lặp lại ở đây; chưa có câu hỏi nào thì ẩn cả mục.
export function SupportSection({ faqs }: { faqs: PublicFAQ[] }) {
  const items = faqs.slice(0, 5);
  if (!items.length) return null;
  return (
    <Band id="hoi-dap" labelledBy="faq-title">
      <SectionTitle id="faq-title" title="Câu hỏi thường gặp" href="/hoi-dap" linkLabel="Xem tất cả" />
      <div className="mt-4 divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border sm:mt-6 border-[var(--public-border)] bg-[var(--public-surface)]">
        {items.map((item, index) => (
          <details key={item.id} className={`group ${index >= 3 ? "max-sm:hidden" : ""}`}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 font-semibold text-[var(--public-ink)] hover:bg-[var(--public-surface-muted)]">
              <span className="min-w-0 flex-1">{item.question}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)] transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <p className="px-4 pb-4 text-base leading-7 text-[var(--public-text-soft)]">{item.answer}</p>
          </details>
        ))}
      </div>
    </Band>
  );
}

export function Partners({ banners, config }: { banners: Banner[]; config?: HomePageSectionConfig }) {
  if (!banners.length) return null;
  return (
    <section aria-label={config?.title || "Đối tác"} className="bg-[var(--public-canvas)]">
      <div className="ui-container py-6 sm:py-8">
        <h2 className="text-sm font-semibold text-[var(--public-muted)]">{config?.title || "Đơn vị phối hợp"}</h2>
        <ul className="mt-3 flex items-center gap-x-8 gap-y-4 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 sm:flex-wrap">
          {banners.map((banner) => (
            <li key={banner.id}>
              {banner.linkUrl ? (
                <a href={safeHref(banner.linkUrl, "#")} target="_blank" rel="noopener noreferrer" aria-label={banner.title}>
                  <SmartImage src={banner.image} alt={banner.title} className="h-9 w-auto max-w-32 object-contain opacity-80 grayscale hover:opacity-100 hover:grayscale-0" loading="lazy" />
                </a>
              ) : (
                <SmartImage src={banner.image} alt={banner.title} className="h-9 w-auto max-w-32 object-contain opacity-80 grayscale" loading="lazy" />
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
