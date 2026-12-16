import Link from "next/link";
import type { ReactNode } from "react";
import { EntityMark } from "@/components/public/entity-mark";
import { SmartImage } from "@/components/ui/smart-image";
import { MEDIA_RATIO } from "@/lib/media-ratio";

type EntityCardProps = {
  /** Đích của cả thẻ (liên kết kéo giãn phủ toàn thẻ qua tiêu đề). */
  href: string;
  title: string;
  /** Ảnh 16:10 ở đầu thẻ; chưa có ảnh thì hiện chữ viết tắt theo `fallbackName` (mặc định là tiêu đề). */
  image?: string | null;
  fallbackName?: string;
  /** Nhãn nhỏ đè lên góc ảnh (Nổi bật, Hỗ trợ BHYT). */
  badges?: ReactNode;
  /** Nhãn danh mục đứng trên tiêu đề (bài viết). */
  tag?: string | null;
  /** Một dòng phụ dưới tiêu đề, cắt gọn. */
  meta?: ReactNode;
  /** Dòng phụ thứ hai (đánh giá, kinh nghiệm, người duyệt), cắt gọn. */
  subline?: ReactNode;
  /** Ảnh chân dung: cùng tỉ lệ 16:10 với mọi thẻ nhưng căn theo phần đầu để không cắt mất mặt. */
  portrait?: boolean;
  compact?: boolean;
  /** Các liên kết nhỏ (giờ trống) nằm trên liên kết kéo giãn của thẻ. */
  chips?: ReactNode;
  /** Một dòng nổi bật ở cuối (giờ trống, giá). */
  highlight?: ReactNode;
  /** Nút hành động. Có `href` riêng thì là liên kết thật (nằm trên liên kết kéo giãn), không thì chỉ là nhãn của thẻ. */
  cta: { label: string; href?: string };
};

// Khung thẻ chung của mọi danh sách (trang chủ và các trang danh mục: chuyên khoa, bác sĩ, gói khám, bài viết): ảnh trên, tên 1 đến 2 dòng, một dòng phụ, một dòng nổi bật, một nút.
// Các thẻ cùng hàng cao bằng nhau (hàng cuộn ngang và lưới đều kéo giãn), nên nút luôn nằm ở đáy thẻ.
export function EntityCard({ href, title, image, fallbackName, badges, tag, meta, subline, portrait = false, compact = false, chips, highlight, cta }: EntityCardProps) {
  return (
    <div className={`group relative h-full overflow-hidden rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] transition-colors hover:border-[var(--public-primary)] motion-reduce:transition-none ${compact ? "grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-4 p-4 sm:p-5" : "flex flex-col"}`}>
      <div className={`relative overflow-hidden bg-[var(--public-primary-soft)] ${compact ? "h-20 w-16 rounded-xl" : portrait ? MEDIA_RATIO.person : MEDIA_RATIO.wide}`}>
        {image ? (
          <SmartImage src={image} widths={compact ? [80, 160] : [320, 480, 800]} sizes={compact ? "4rem" : "(max-width: 639px) 76vw, (max-width: 1023px) 40vw, 25vw"} alt="" width={compact ? 80 : 480} height={compact ? 100 : portrait ? 360 : 270} className={`h-full w-full object-cover ${portrait ? "object-top" : ""}`} />
        ) : (
          <EntityMark name={fallbackName || title} className="text-3xl" />
        )}
        {badges ? <p className="absolute left-2 top-2 flex flex-wrap gap-1.5 text-xs font-medium">{badges}</p> : null}
      </div>
      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${compact ? "h-full" : "p-3 sm:p-3.5"}`}>
        {tag ? <span className="w-fit max-w-full truncate rounded-full bg-[var(--public-primary-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--public-primary-dark)]">{tag}</span> : null}
        <h3 className="line-clamp-2 text-base font-semibold leading-tight text-[var(--public-ink)]">
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] group-hover:text-[var(--public-primary)]">{title}</Link>
        </h3>
        {meta ? <p className="line-clamp-1 text-sm text-[var(--public-muted)]">{meta}</p> : null}
        {subline ? <p className={`${compact ? "" : "line-clamp-1"} text-sm text-[var(--public-muted)]`}>{subline}</p> : null}
        {chips ? <p className="relative z-10 mt-1 flex flex-wrap gap-1.5">{chips}</p> : null}
        {highlight ? <div className="mt-auto pt-1 text-sm font-semibold tabular-nums">{highlight}</div> : null}
        {cta.href ? (
          <Link href={cta.href} className="public-button-primary relative z-10 mt-2 inline-flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold">{cta.label}</Link>
        ) : (
          <span className="public-button-secondary mt-2 inline-flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold">{cta.label}</span>
        )}
      </div>
    </div>
  );
}
