import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { ArticleContent } from "@/components/public/article-content";
import { ArticleOutline } from "@/components/public/article-outline";
import { AskKunButton } from "@/components/public/ask-kun-button";
import { ArticleEntityCard } from "@/components/public/entity-cards";
import { CatalogHeader } from "@/components/public/catalog-parts";
import { ReadingProgress } from "@/components/public/reading-progress";
import { SummarizeWithKun } from "@/components/public/summarize-with-kun";
import { estimateReadingMinutes, getOutline, parseMarkdown } from "@/lib/markdown";
import { ServerApiError, serverApiRequest } from "@/lib/server-api";
import { absoluteUrl, buildBreadcrumbJsonLd, buildNoIndexMetadata, buildOpenGraph, cleanText, jsonLdString, truncateText } from "@/lib/seo";
import type { Article, PublicArticleList } from "@/lib/types";
import { SmartImage } from "@/components/ui/smart-image";
import { MEDIA_RATIO } from "@/lib/media-ratio";

type PageProps = { params: Promise<{ slug: string }> };

const getArticle = cache(async (slug: string) => serverApiRequest<Article>(`/articles/${slug}`, { next: { revalidate: 300 } }));

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "");

// Bài cùng chuyên mục (không tính bài đang xem); lỗi hoặc không có thì không hiện khối này.
async function getRelatedArticles(article: Article) {
  if (!article.category) return [];
  try {
    const result = await serverApiRequest<PublicArticleList>("/articles", { query: { category: article.category, limit: 4 }, next: { revalidate: 300 } });
    return result.items.filter((item) => item.slug !== article.slug).slice(0, 3);
  } catch {
    return [];
  }
}

// Bài cùng chuyên mục tải sau, không chặn phần nội dung chính: bài hiện ngay khi có dữ liệu bài, khối này đến sau.
async function RelatedArticles({ article }: { article: Article }) {
  const related = await getRelatedArticles(article);
  if (!related.length) return null;
  return (
    <section aria-labelledby="related-title" className="mt-10 border-t border-[var(--public-divider)] pt-6">
      <h2 id="related-title" className="text-xl font-bold">Bài viết cùng chuyên mục</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-3">
        {related.map((item, index) => <li key={item.id} style={{ "--i": index } as React.CSSProperties} className="catalog-rise"><ArticleEntityCard article={item} /></li>)}
      </ul>
    </section>
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const article = await getArticle(slug);
    return buildOpenGraph({
      title: article.title,
      description: truncateText(cleanText(article.summary, `Bài viết kiến thức sức khỏe: ${article.title}`)),
      path: `/kien-thuc/${slug}`,
      image: article.coverImage,
    });
  } catch {
    return buildNoIndexMetadata({ title: "Bài viết kiến thức sức khỏe", description: "Bài viết kiến thức sức khỏe do đội ngũ bác sĩ biên soạn và duyệt." });
  }
}

export default async function KnowledgeArticlePage({ params }: PageProps) {
  const { slug } = await params;
  let article: Article;
  try {
    article = await getArticle(slug);
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) notFound();
    throw error;
  }

  const blocks = parseMarkdown(article.content);
  const outline = getOutline(blocks);
  const description = cleanText(article.summary, `Bài viết kiến thức sức khỏe: ${article.title}`);
  const bookingHref = article.department ? `/dat-lich?departmentId=${article.department.id}` : "/dat-lich";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MedicalWebPage",
    name: article.title,
    headline: article.title,
    description,
    url: absoluteUrl(`/kien-thuc/${slug}`),
    inLanguage: "vi-VN",
    datePublished: article.publishedAt ?? undefined,
    dateModified: article.updatedAt,
    lastReviewed: article.reviewedAt ?? undefined,
    reviewedBy: article.reviewerName ? { "@type": "Person", name: article.reviewerName } : undefined,
    author: article.authorName ? { "@type": "Person", name: article.authorName } : undefined,
    publisher: { "@id": absoluteUrl("/#organization") },
    about: article.department ? { "@type": "MedicalSpecialty", name: article.department.name } : undefined,
  };
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Trang chủ", path: "/" },
    { name: "Kiến thức sức khỏe", path: "/kien-thuc" },
    { name: article.title, path: `/kien-thuc/${slug}` },
  ]);

  return (
    <main className="min-h-screen bg-[var(--public-canvas)] text-[var(--public-ink)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbJsonLd) }} />
      <CatalogHeader
        brand
        current={article.title}
        title={article.title}
        description={article.summary || undefined}
        trail={[{ label: "Kiến thức sức khỏe", href: "/kien-thuc" }]}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/90">
          {article.category ? <span className="rounded-full border border-white/50 px-3 py-0.5 font-medium text-white">{article.category}</span> : null}
          {article.authorName ? <span>Biên soạn: {article.authorName}</span> : null}
          <span>Cập nhật {formatDate(article.updatedAt)}</span>
          <span>{estimateReadingMinutes(article.content)} phút đọc</span>
          {article.reviewerName ? <span className="inline-flex items-center gap-1 font-medium text-white"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Bác sĩ duyệt</span> : null}
        </div>
      </CatalogHeader>
      <ReadingProgress targetId="noi-dung-bai-viet" />

      <div className="ui-container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8 py-5 sm:py-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <article id="bai-viet" className="min-w-0 max-w-3xl">
          {article.coverImage ? (
            <SmartImage src={article.coverImage} alt="" width={1200} height={675} widths={[480, 800, 1200, 1600]} sizes="(min-width: 800px) 768px, calc(100vw - 2rem)" fetchPriority="high" decoding="async" className={`${MEDIA_RATIO.wide} w-full rounded-xl object-cover`} />
          ) : null}

          <div className="mt-4"><SummarizeWithKun slug={article.slug} /></div>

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

          <Suspense fallback={null}>
            <RelatedArticles article={article} />
          </Suspense>
        </article>

        <aside className={`space-y-4 lg:sticky lg:top-28 ${outline.length <= 1 ? "hidden lg:block" : ""}`}>
          {outline.length > 1 ? <ArticleOutline items={outline} /> : null}
          <section aria-label="Đặt lịch khám" className="hidden rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4 lg:block">
            <p className="text-base font-semibold">{article.department ? `Đặt lịch khám ${article.department.name}` : "Đặt lịch khám"}</p>
            <p className="mt-1 text-sm leading-6 text-[var(--public-text-soft)]">Chọn bác sĩ và giờ còn trống.</p>
            <div className="mt-3 space-y-2">
              <Link href={bookingHref} className="public-button-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold">
                Đặt lịch
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <AskKunButton label="Hỏi Kun về bài này" start={{
                type: "ASK_QUESTION",
                label: "Hỏi Kun về bài này",
                payload: { question: `Giải thích thêm nội dung trong bài viết “${article.title}”.` },
              }} />
            </div>
          </section>
        </aside>
      </div>

      {/* Điện thoại: thanh nút đặt lịch cố định dưới màn hình, dùng chung kiểu với trang đặt lịch. */}
      <div className="lg:hidden">
        <div className="booking-action-bar">
          <div className="booking-action-bar__inner">
            <Link href={bookingHref} className="public-button-primary inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold">
              {article.department ? `Đặt lịch khám ${article.department.name}` : "Đặt lịch khám"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
