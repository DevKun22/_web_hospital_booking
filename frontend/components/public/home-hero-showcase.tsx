"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { HomeHeroSlider } from "@/components/public/home-hero-slider";
import { SmartImage } from "@/components/ui/smart-image";
import { resizedImageUrl } from "@/lib/image-sizes";
import { safeHref } from "@/lib/safe-href";
import type { Banner } from "@/lib/types";

const MAX_SLIDES = 5;

// Đầu trang chủ khi có banner: tiêu đề và mô tả bên trái là của chính banner đang chiếu (do quản trị nhập) và đổi cùng banner;
// nền chìm lấy ảnh đang chiếu (bản rất nhỏ, làm mờ, phủ màu thương hiệu để chữ trắng vẫn rõ). Mọi banner xếp chồng trong một ô lưới
// nên khung chữ luôn cao bằng bản dài nhất, chuyển banner không làm nội dung bên dưới nhảy. Tiêu đề chính (h1) giữ cố định cho tìm kiếm và đọc màn hình.
export function HomeHeroShowcase({ banners, headline, children, className }: { banners: Banner[]; headline: string; children: ReactNode; className: string }) {
  const [active, setActive] = useState(0);
  const slides = banners.slice(0, MAX_SLIDES);
  return (
    <>
      <div aria-hidden="true" className="hero-ambient pointer-events-none absolute inset-0 overflow-hidden">
        {slides.map((banner, index) => (
          <div key={banner.id} data-active={index === active} className="hero-ambient__layer">
            <SmartImage src={resizedImageUrl(banner.image, 160)} alt="" width={160} height={100} loading="lazy" fetchPriority="low" />
          </div>
        ))}
        <div className="hero-ambient__shade" />
      </div>
      <div className={className}>
        <div>
          <h1 id="home-title" className="sr-only">{headline}</h1>
          <div className="hero-copy grid">
            {slides.map((banner, index) => {
              const href = banner.linkUrl ? safeHref(banner.linkUrl) : null;
              return (
                <div key={banner.id} data-active={index === active} aria-hidden={index !== active} className="hero-copy__slide" style={{ gridArea: "1 / 1" }}>
                  <p className="text-[1.75rem] font-semibold leading-tight text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">{banner.title}</p>
                  {banner.subtitle ? <p className="mt-3 line-clamp-3 max-w-xl text-base leading-7 text-white/90 sm:text-lg">{banner.subtitle}</p> : null}
                  {href ? (
                    <Link prefetch={false} href={href} tabIndex={index === active ? undefined : -1} className="group mt-4 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-white underline-offset-4 hover:underline">
                      Xem chi tiết
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              );
            })}
          </div>
          {children}
        </div>
        <div>
          <HomeHeroSlider banners={slides} onSlide={setActive} />
        </div>
      </div>
    </>
  );
}
