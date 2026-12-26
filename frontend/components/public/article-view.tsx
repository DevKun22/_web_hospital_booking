import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { ArticleContent } from "@/components/public/article-content";
import { ArticleOutline } from "@/components/public/article-outline";
import { CatalogHeader } from "@/components/public/catalog-parts";
import { SmartImage } from "@/components/ui/smart-image";
import { estimateReadingMinutes, getOutline, parseMarkdown } from "@/lib/markdown";
import { MEDIA_RATIO } from "@/lib/media-ratio";
import type { Article } from "@/lib/types";

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "");

export type ArticleViewData = Pick<Article, "title" | "summary" | "category" | "content" | "coverImage" | "authorName" | "reviewerName" | "reviewedAt" | "updatedAt"> & {
  department: { id: string; name: string } | null;
};

type ArticleViewProps = {
  article: ArticleViewData;
  /** Những phần chỉ có ở trang công khai: thanh tiến độ đọc, tóm tắt, bài liên quan, nút hỏi Kun. */
  progress?: ReactNode;
  tools?: ReactNode;
  related?: ReactNode;
  askKun?: ReactNode;
};

/** Một bài viết như người đọc thấy. Trang công khai và bản xem trước trong khu quản trị cùng dùng, nên hai nơi không lệch nhau. */
export function ArticleView({ article, progress, tools, related, askKun }: ArticleViewProps) {
  const blocks = parseMarkdown(article.content);
  const outline = getOutline(blocks);
  const bookingHref = article.department ? `/dat-lich?departmentId=${article.department.id}` : "/dat-lich";
  const bookingLabel = article.department ? `Đặt lịch khám ${article.department.name}` : "Đặt lịch khám";

  return (
    <>
      <CatalogHeader brand current={article.title} title={article.title} description={article.summary || undefined} trail={[{ label: "Kiến thức sức khỏe", href: "/kien-thuc" }]}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/90">
          {article.category ? <span className="rounded-full border border-white/50 px-3 py-0.5 font-medium text-white">{article.category}</span> : null}
          {article.authorName ? <span>Biên soạn: {article.authorName}</span> : null}
          <span>Cập nhật {formatDate(article.updatedAt)}</span>
          <span>{estimateReadingMinutes(article.content)} phút đọc</span>
        </div>
      </CatalogHeader>
      {progress}

      <div className="ui-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-5 sm:py-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <article id="bai-viet" className="min-w-0 max-w-3xl">
          {article.coverImage ? (
            <SmartImage src={article.coverImage} alt="" width={1200} height={675} widths={[480, 800, 1200, 1600]} sizes="(min-width: 800px) 768px, calc(100vw - 2rem)" fetchPriority="high" decoding="async" className={`${MEDIA_RATIO.wide} w-full rounded-xl object-cover`} />
          ) : null}

          {tools ? <div className="mt-4">{tools}</div> : null}

          {article.reviewerName ? (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-[var(--public-success-soft)] px-3 py-2 text-sm text-[var(--public-success)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Nội dung đã được {article.reviewerName} duyệt{article.reviewedAt ? ` ngày ${formatDate(article.reviewedAt)}` : ""}.
              </span>
            </p>
          ) : null}

          <div id="noi-dung-bai-viet" className="mt-6">
            <ArticleContent blocks={blocks} />
          </div>

          <p className="mt-8 rounded-lg border border-[var(--public-border)] bg-[var(--public-surface-muted)] p-4 text-sm leading-6 text-[var(--public-text-soft)]">
            Đây là thông tin tham khảo, không thay thế tư vấn, chẩn đoán hay điều trị của bác sĩ. Nếu có dấu hiệu nặng hoặc kéo dài, hãy đến cơ sở y tế gần nhất.
          </p>

          {related}
        </article>

        <aside className={`space-y-4 lg:sticky lg:top-28 ${outline.length <= 1 ? "hidden lg:block" : ""}`}>
          {outline.length > 1 ? <ArticleOutline items={outline} /> : null}
          <section aria-label="Đặt lịch khám" className="hidden rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4 lg:block">
            <p className="text-base font-semibold">{bookingLabel}</p>
            <p className="mt-1 text-sm leading-6 text-[var(--public-text-soft)]">Chọn bác sĩ và giờ còn trống.</p>
            <div className="mt-3 space-y-2">
              <Link href={bookingHref} className="public-button-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold">
                Đặt lịch
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {askKun}
            </div>
          </section>
        </aside>
      </div>

      {/* Điện thoại: thanh nút đặt lịch cố định dưới màn hình, dùng chung kiểu với trang đặt lịch. */}
      <div className="lg:hidden">
        <div className="booking-action-bar">
          <div className="booking-action-bar__inner">
            <Link href={bookingHref} className="public-button-primary inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold">
              {bookingLabel}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
