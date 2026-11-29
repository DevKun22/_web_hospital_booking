import Image from "next/image";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { cn } from "@/lib/utils";

type BrandLogoVariant = "horizontal" | "full" | "icon" | "light";
type BrandLogoSize = "sm" | "md" | "lg";

export type BrandLogoProps = {
  variant?: BrandLogoVariant;
  size?: BrandLogoSize;
  showTagline?: boolean;
  className?: string;
  // Biểu tượng chỉ để trang trí khi đã có chữ DevKunCare bên cạnh.
  decorative?: boolean;
};

// Kích thước gốc của từng tệp SVG (Brand Kit DK), khai báo trước để không gây dịch bố cục (CLS).
// `dark` là bản trắng cho giao diện tối: ngang và đứng dùng logo-light (nền trong suốt), biểu tượng dùng logo-icon-light.
const FILES = {
  horizontal: { src: "/branding/logo-horizontal.svg", dark: "/branding/logo-light.svg", width: 631, height: 120 },
  full: { src: "/branding/logo-full.svg", dark: "/branding/logo-full-light.svg", width: 428, height: 258 },
  icon: { src: "/branding/logo-icon.svg", dark: "/branding/logo-icon-light.svg", width: 192, height: 192 },
  light: { src: "/branding/logo-light.svg", dark: null, width: 631, height: 120 },
} as const;

// Chiều cao hiển thị (px); riêng logo đầy đủ tính theo chiều rộng.
const HEIGHT: Record<Exclude<BrandLogoVariant, "full">, Record<BrandLogoSize, number>> = {
  horizontal: { sm: 24, md: 32, lg: 44 },
  icon: { sm: 24, md: 32, lg: 48 },
  light: { sm: 24, md: 32, lg: 44 },
};
const FULL_WIDTH: Record<BrandLogoSize, number> = { sm: 160, md: 220, lg: 280 };

export function BrandLogo({
  variant = "horizontal",
  size = "md",
  showTagline = false,
  className,
  decorative = false,
}: BrandLogoProps) {
  const file = FILES[variant];
  const height = variant === "full" ? Math.round((FULL_WIDTH[size] * file.height) / file.width) : HEIGHT[variant][size];
  const width = Math.round((height * file.width) / file.height);
  const alt = decorative ? "" : variant === "full" ? `${BRAND_NAME} - ${BRAND_TAGLINE}` : BRAND_NAME;

  const image = (src: string, extra?: string) => (
    <Image
      src={src}
      alt={alt}
      aria-hidden={decorative || undefined}
      width={width}
      height={height}
      unoptimized
      priority={size !== "sm"}
      className={cn("brand-logo__img", extra)}
      style={{ width, height }}
    />
  );

  return (
    <span className={cn("brand-logo inline-flex flex-col items-start", className)}>
      {file.dark ? (
        <>
          {image(file.src, "brand-logo__on-light")}
          {image(file.dark, "brand-logo__on-dark")}
        </>
      ) : (
        image(file.src)
      )}
      {showTagline && variant !== "full" ? (
        <span className="mt-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[var(--dk-teal-ink)]">
          {BRAND_TAGLINE}
        </span>
      ) : null}
    </span>
  );
}
