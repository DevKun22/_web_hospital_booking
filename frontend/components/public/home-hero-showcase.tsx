"use client";

import { useState, type ReactNode } from "react";
import { HomeHeroSlider } from "@/components/public/home-hero-slider";
import { SmartImage } from "@/components/ui/smart-image";
import { resizedImageUrl } from "@/lib/image-sizes";
import type { Banner } from "@/lib/types";

// Đầu trang chủ khi có banner: nền chìm lấy chính ảnh đang chiếu (bản rất nhỏ, làm mờ, phủ màu thương hiệu để chữ trắng vẫn rõ),
// mờ dần sang ảnh kế và phóng rất chậm. Chữ bên trái do máy chủ dựng (children); trình chiếu bên phải điều khiển nền.
export function HomeHeroShowcase({ banners, children, className }: { banners: Banner[]; children: ReactNode; className: string }) {
  const [active, setActive] = useState(0);
  return (
    <>
      <div aria-hidden="true" className="hero-ambient pointer-events-none absolute inset-0 overflow-hidden">
        {banners.slice(0, 5).map((banner, index) => (
          <div key={banner.id} data-active={index === active} className="hero-ambient__layer">
            <SmartImage src={resizedImageUrl(banner.image, 160)} alt="" width={160} height={100} loading="lazy" fetchPriority="low" />
          </div>
        ))}
        <div className="hero-ambient__shade" />
      </div>
      <div className={className}>
        {children}
        <div>
          <HomeHeroSlider banners={banners} onSlide={setActive} />
        </div>
      </div>
    </>
  );
}
