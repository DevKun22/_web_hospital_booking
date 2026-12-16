import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { EntityMark } from "@/components/public/entity-mark";
import { SmartImage } from "@/components/ui/smart-image";
import { SectionTitle } from "@/features/home/home-parts";
import { MEDIA_RATIO } from "@/lib/media-ratio";
import type { ArticleSummary, PublicArticleList } from "@/lib/types";

const MAX_CATEGORIES = 5;
const SIDE_ARTICLES = 3;

const dateOf = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "");
const metaOf = (article: ArticleSummary) => [article.category || "Kiến thức sức khỏe", dateOf(article.publishedAt ?? article.reviewedAt)].filter(Boolean).join(" · ");

function ArticleTile({ article, lead = false }: { article: ArticleSummary; lead?: boolean }) {
  return (
    <article className={`group relative flex h-full overflow-hidden rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] transition-all duration-300 hover:-translate-y-1 hover:border-[var(--public-primary)] hover:shadow-lg motion-reduce:transform-none motion-reduce:transition-none ${lead ? "flex-col" : "items-stretch"}`}>
      <div className={`relative shrink-0 overflow-hidden bg-[var(--public-primary-soft)] ${lead ? MEDIA_RATIO.wide : "w-24 sm:w-32"}`}>
        {article.coverImage ? (
          <SmartImage src={article.coverImage} widths={lead ? [480, 800, 1200] : [160, 320]} sizes={lead ? "(max-width: 1023px) 100vw, 50vw" : "8rem"} alt="" width={lead ? 800 : 160} height={lead ? 450 : 120} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none" />
        ) : (
          <EntityMark name={article.title} className="text-2xl" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-3 sm:p-4">
        <p className="truncate text-sm text-[var(--public-muted)]">{metaOf(article)}</p>
        <h3 className={`line-clamp-2 font-semibold leading-snug text-[var(--public-ink)] ${lead ? "text-lg sm:text-xl" : "text-base"}`}>
          <Link href={`/kien-thuc/${article.slug}`} className="after:absolute after:inset-0 after:content-[''] group-hover:text-[var(--public-primary)]">{article.title}</Link>
        </h3>
        <div className="flex items-center justify-between gap-2">
          {article.reviewerName ? (
            <p className="inline-flex items-center gap-1.5 text-sm text-[var(--public-success)]"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />Bác sĩ duyệt</p>
          ) : <span />}
          <ArrowRight className="h-4 w-4 shrink-0 -translate-x-1 text-[var(--public-primary)] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none" aria-hidden="true" />
        </div>
      </div>
    </article>
  );
}

// Mục kiến thức sức khỏe ở trang chủ: bài mới nhất làm bài lớn, ba bài kế tiếp xếp gọn bên cạnh. Nhờ Kun tóm tắt nằm ở trang bài viết.
// Dữ liệu tải trên máy chủ cùng trang; chưa có bài nào được xuất bản thì ẩn hẳn mục.
export function HomeArticles({ articles }: { articles: PublicArticleList | null | undefined }) {
  const [lead, ...rest] = articles?.items ?? [];
  if (!lead) return null;
  const side = rest.slice(0, SIDE_ARTICLES);
  const categories = (articles?.categories ?? []).slice(0, MAX_CATEGORIES);

  return (
    <section id="kien-thuc" aria-labelledby="articles-title" className="bg-[var(--public-surface)]">
      <div className="ui-container py-6 sm:py-14">
        <SectionTitle id="articles-title" eyebrow="Đọc trước buổi khám" title="Kiến thức sức khỏe" description="Thông tin tham khảo, hướng dẫn chuẩn bị và chăm sóc sức khỏe." href="/kien-thuc" linkLabel="Tất cả bài viết" />

        {categories.length ? (
          <nav aria-label="Danh mục bài viết" className="mt-5 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pr-10 max-sm:[mask-image:linear-gradient(to_right,#000_88%,transparent)] max-sm:[scrollbar-width:none] sm:flex-wrap">
            {categories.map((item) => (
              <Link prefetch={false}
                key={item.name}
                href={`/kien-thuc?category=${encodeURIComponent(item.name)}`}
                className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-[var(--public-border)] px-3.5 text-sm text-[var(--public-text-soft)] transition hover:border-[var(--public-primary)] hover:text-[var(--public-primary)]"
              >
                {item.name}
              </Link>
            ))}
          </nav>
        ) : null}

        <div className={`mt-4 grid gap-4 sm:mt-6 ${side.length ? "lg:grid-cols-2" : ""}`}>
          <div data-reveal="rise" className="min-w-0">
            <ArticleTile article={lead} lead />
          </div>
          {side.length ? (
            <ul data-reveal-group="rise" className="grid auto-rows-fr gap-3">
              {side.map((article) => <li key={article.id}><ArticleTile article={article} /></li>)}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}
