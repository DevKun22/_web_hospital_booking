import Link from "next/link";
import { ArrowRight, CalendarCheck, ClipboardList, Stethoscope, UserRoundSearch, MapPin } from "lucide-react";
import { HomeHeroAskKun } from "@/components/public/home-hero-ask-kun";
import { HomeHeroSlider } from "@/components/public/home-hero-slider";
import { PublicGlobalSearch } from "@/components/public/public-global-search";
import type { PublicHomeData } from "@/components/public/public-home-types";

const PATHS = [
  { href: "/chuyen-khoa", title: "Tìm chuyên khoa", text: "Bắt đầu từ nhu cầu khám", icon: Stethoscope },
  { href: "/bac-si", title: "Chọn bác sĩ", text: "Xem chuyên môn và giờ khám", icon: UserRoundSearch },
  { href: "/goi-kham", title: "Khám theo gói", text: "Xem hạng mục và chi phí", icon: ClipboardList },
] as const;

export function HomeHero({ data }: { data: Pick<PublicHomeData, "heroBanners" | "homeConfig"> }) {
  return (
    <section aria-labelledby="home-title" className="relative border-b border-[var(--public-border)] bg-[var(--public-canvas)]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top_right,var(--public-primary-soft),transparent_70%)]" aria-hidden="true" />
      <div className="ui-container relative grid items-center gap-7 py-7 sm:py-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-x-12 lg:gap-y-9 lg:py-12">
        <div className="contents">
          <div className="order-1 min-w-0">
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--public-primary)]"><span className="h-1.5 w-6 rounded-full bg-[var(--public-care-mint)]" aria-hidden="true" />Chủ động cho buổi khám</p>
            <h1 id="home-title" className="max-w-2xl text-3xl font-semibold leading-[1.2] tracking-tight text-[var(--public-ink)] sm:text-4xl xl:text-5xl">Tìm đúng nơi khám.<br /><span className="text-[var(--public-primary)]">Chọn giờ phù hợp.</span></h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-[var(--public-text-soft)]">Xem chuyên khoa, bác sĩ và chi phí dự kiến trước khi đặt lịch. Khách vãng lai có thể đặt lịch bằng email.</p>
            <div className="relative z-20 mt-5 max-w-xl"><PublicGlobalSearch /></div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link prefetch={false} href="/dat-lich" className="public-button-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold"><CalendarCheck className="h-5 w-5" aria-hidden="true" />Đặt lịch khám</Link>
              <HomeHeroAskKun />
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-[var(--public-muted)]"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />Kiểm tra nơi khám, giờ và chi phí trước khi xác nhận.</p>
          </div>
          {data.heroBanners.length ? <div className="order-3 min-w-0 lg:order-2"><HomeHeroSlider banners={data.heroBanners} /></div> : (
            <aside className="order-3 rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-6 sm:p-8 lg:order-2">
              <p className="text-sm font-semibold text-[var(--public-primary)]">Chuẩn bị trước khi đến khám</p>
              <h2 className="mt-3 text-2xl font-semibold">Thông tin rõ ràng cho từng lựa chọn</h2>
              <ul className="mt-5 space-y-4 text-base text-[var(--public-text-soft)]"><li>Chuyên môn và hồ sơ bác sĩ</li><li>Hạng mục, chi phí dự kiến của gói khám</li><li>Ngày, giờ và cơ sở theo lịch đã chọn</li></ul>
              <Link href="/huong-dan/dat-lich" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--public-primary)]">Xem hướng dẫn đặt lịch <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </aside>
          )}
        </div>
        {data.homeConfig?.sections.serviceHub.enabled !== false ? (
          <nav aria-label="Chọn cách tìm dịch vụ" className="order-2 grid gap-3 sm:grid-cols-3 lg:order-3 lg:col-span-2">
            {PATHS.map(({ href, title, text, icon: Icon }) => (
              <Link key={href} prefetch={false} href={href} className="group flex min-w-0 items-center gap-3 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4 transition-colors hover:border-[var(--public-primary)]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--public-primary-soft)] text-[var(--public-primary)]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><strong className="block text-base font-semibold">{title}</strong><span className="mt-1 block text-sm text-[var(--public-muted)]">{text}</span></span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[var(--public-primary)] transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
    </section>
  );
}
