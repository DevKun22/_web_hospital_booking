import Link from "next/link";
import type { ReactNode } from "react";
import { EntityMark } from "@/components/public/entity-mark";
import { SmartImage } from "@/components/ui/smart-image";

type HomeCardProps = {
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
  /** Ảnh chân dung: tỉ lệ 4:3 và căn theo phần đầu để không cắt mất mặt. */
  portrait?: boolean;
  /** Thẻ đầu của mục bài viết trên máy tính: ảnh rộng hơn, tiêu đề lớn và đoạn tóm tắt. */
  lead?: boolean;
  summary?: string | null;
  /** Các liên kết nhỏ (giờ trống) nằm trên liên kết kéo giãn của thẻ. */
  chips?: ReactNode;
  /** Một dòng nổi bật ở cuối (giờ trống, giá). */
  highlight?: ReactNode;
  /** Nút hành động. Có `href` riêng thì là liên kết thật (nằm trên liên kết kéo giãn), không thì chỉ là nhãn của thẻ. */
  cta: { label: string; href?: string };
};

// Khung thẻ chung của trang chủ (chuyên khoa, bác sĩ, gói khám, bài viết): ảnh trên, tên 1 đến 2 dòng, một dòng phụ, một dòng nổi bật, một nút.
// Các thẻ cùng hàng cao bằng nhau (hàng cuộn ngang và lưới đều kéo giãn), nên nút luôn nằm ở đáy thẻ.
export function HomeCard({ href, title, image, fallbackName, badges, tag, meta, subline, portrait = false, lead = false, summary, chips, highlight, cta }: HomeCardProps) {
  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--public-primary)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className={`relative overflow-hidden bg-[var(--public-primary-soft)] ${portrait ? "aspect-[4/3]" : "aspect-[16/10]"} ${lead ? "lg:aspect-[16/9]" : ""}`}>
        {image ? (
          <SmartImage src={image} widths={[320, 480, 800]} sizes="(max-width: 639px) 76vw, (max-width: 1023px) 40vw, 25vw" alt="" width={480} height={300} className={`h-full w-full object-cover ${portrait ? "object-top" : ""} transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none`} />
        ) : (
          <EntityMark name={fallbackName || title} className="text-3xl" />
        )}
        {badges ? <p className="absolute left-2 top-2 flex flex-wrap gap-1.5 text-xs font-medium">{badges}</p> : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-3.5">
        {tag ? <span className="w-fit max-w-full truncate rounded-full bg-[var(--public-primary-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--public-primary-dark)]">{tag}</span> : null}
        <h3 className={`line-clamp-2 min-h-[2.5em] font-semibold leading-tight text-[var(--public-ink)] ${lead ? "text-base lg:text-xl" : "text-base"}`}>
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] hover:text-[var(--public-primary)]">{title}</Link>
        </h3>
        {meta ? <p className="line-clamp-1 text-sm text-[var(--public-muted)]">{meta}</p> : null}
        {subline ? <p className="line-clamp-1 text-sm text-[var(--public-muted)]">{subline}</p> : null}
        {lead && summary ? <p className="mt-1 hidden line-clamp-2 text-sm text-[var(--public-text-soft)] lg:block">{summary}</p> : null}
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
