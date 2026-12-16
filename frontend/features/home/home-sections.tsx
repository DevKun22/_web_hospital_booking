import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { safeHref } from "@/lib/safe-href";
import { DoctorEntityCard } from "@/components/public/entity-cards";
import { getVietnamDateInput } from "@/lib/date";
import { SmartImage } from "@/components/ui/smart-image";
import { Band, SectionTitle, Skeleton } from "@/features/home/home-parts";
import type { Banner, DoctorProfile, HomePageConfigValue, HomePageSectionConfig, PublicFAQ } from "@/lib/types";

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
          <Link prefetch={false} href={safeHref(announcement.ctaHref)} className="font-semibold underline underline-offset-4">{announcement.ctaLabel}</Link>
        ) : null}
      </p>
    </div>
  );
}

export function DoctorsSection({ doctors, config, loading }: { doctors: DoctorProfile[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !doctors.length) return null;
  const today = getVietnamDateInput();
  return (
    <Band id="bac-si" tone="tint" labelledBy="doctors-title">
      <SectionTitle id="doctors-title" eyebrow={config?.eyebrow || "Đội ngũ bác sĩ"} title={config?.title || "Tìm bác sĩ cho buổi khám"} description={config?.description || "Xem chuyên môn, phí khám dự kiến và giờ gợi ý."} href="/bac-si" linkLabel="Tất cả bác sĩ" />
      <div className="mt-4 sm:mt-6">
        {loading ? <Skeleton /> : <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{doctors.map((doctor) => <li key={doctor.id} className="min-w-0"><DoctorEntityCard doctor={doctor} today={today} compact /></li>)}</ul>}
      </div>
    </Band>
  );
}

// Hỏi đáp rút gọn dùng thẻ details nên không cần JavaScript; cùng dữ liệu với trang Hỏi đáp. Máy tính: tiêu đề và lối liên hệ bên trái,
// câu hỏi bên phải. Chưa có câu hỏi nào thì ẩn cả mục.
export function SupportSection({ faqs }: { faqs: PublicFAQ[] }) {
  const items = faqs.slice(0, 5);
  if (!items.length) return null;
  return (
    <Band id="hoi-dap" labelledBy="faq-title">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
        <div>
          <SectionTitle id="faq-title" title="Câu hỏi thường gặp" href="/hoi-dap" linkLabel="Xem tất cả" />
          <p className="mt-3 text-base text-[var(--public-muted)]">Chưa thấy câu trả lời cần tìm?</p>
          <Link prefetch={false} href="/ho-tro" className="public-button-secondary mt-3 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold">Liên hệ hỗ trợ</Link>
        </div>
        <div className="divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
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
