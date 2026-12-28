"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { HomeHeroSlider } from "@/components/public/home-hero-slider";
import { SmartImage } from "@/components/ui/smart-image";
import { resizedImageUrl } from "@/lib/image-sizes";
import { safeHref } from "@/lib/safe-href";
import type { Banner } from "@/lib/types";

const AMBIENT_WIDTH = 24;

// Đầu trang chủ khi có banner: tiêu đề và mô tả bên trái là của chính banner đang chiếu (do quản trị nhập) và đổi cùng banner;
// nền chìm lấy ảnh đang chiếu, phủ màu thương hiệu để chữ trắng vẫn rõ. Ảnh chỉ rộng 24 px nên phóng to là tự mờ: dùng bộ lọc làm mờ thì máy yếu rớt khung hình mỗi lần chuyển.
// Ảnh không thu nhỏ được theo địa chỉ thì bỏ nền chìm. Mọi banner xếp chồng trong một ô lưới
// nên khung chữ luôn cao bằng bản dài nhất, chuyển banner không làm nội dung bên dưới nhảy. Tiêu đề chính (h1) giữ cố định cho tìm kiếm và đọc màn hình.
export function HomeHeroShowcase({ banners, headline, children, className }: { banners: Banner[]; headline: string; children: ReactNode; className: string }) {
  const [active, setActive] = useState(0);
  return (
    <>
      <div aria-hidden="true" className="hero-ambient pointer-events-none absolute inset-0 overflow-hidden">
        {banners.map((banner, index) => {
          const tiny = resizedImageUrl(banner.image, AMBIENT_WIDTH);
          return (
            <div key={banner.id} data-active={index === active} className="hero-ambient__layer">
              {tiny !== banner.image ? <SmartImage src={tiny} alt="" width={AMBIENT_WIDTH} height={16} loading="lazy" fetchPriority="low" /> : null}
            </div>
          );
        })}
        <div className="hero-ambient__shade" />
      </div>
      <div className={className}>
        <div>
          <h1 id="home-title" className="sr-only">{headline}</h1>
          <div className="hero-copy grid">
            {banners.map((banner, index) => {
              const href = banner.linkUrl ? safeHref(banner.linkUrl) : null;
              return (
                <div key={banner.id} data-active={index === active} aria-hidden={index !== active} className="hero-copy__slide" style={{ gridArea: "1 / 1" }}>
                  <p className="text-[1.75rem] font-semibold leading-tight text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.15]">{banner.title}</p>
                  {banner.subtitle ? <p className="mt-3 line-clamp-3 max-w-xl text-base leading-7 text-white/90 sm:text-lg">{banner.subtitle}</p> : null}
                  {href && banner.linkLabel ? (
                    <Link prefetch={false} href={href} tabIndex={index === active ? undefined : -1} className="group mt-2 inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-white underline underline-offset-4">
                      {banner.linkLabel}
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
          <HomeHeroSlider banners={banners} onSlide={setActive} />
        </div>
      </div>
    </>
  );
}
