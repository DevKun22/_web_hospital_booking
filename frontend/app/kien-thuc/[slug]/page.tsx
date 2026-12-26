import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { ArticleView } from "@/components/public/article-view";
import { AskKunButton } from "@/components/public/ask-kun-button";
import { ArticleEntityCard } from "@/components/public/entity-cards";
import { ReadingProgress } from "@/components/public/reading-progress";
import { articleSpeechText } from "@/lib/article-speech";
import { ListenButton } from "@/components/chatbot/listen-button";
import { SummarizeWithKun } from "@/components/public/summarize-with-kun";
import { ServerApiError, serverApiRequest } from "@/lib/server-api";
import { absoluteUrl, buildBreadcrumbJsonLd, buildNoIndexMetadata, buildOpenGraph, cleanText, jsonLdString, truncateText } from "@/lib/seo";
import type { Article, PublicArticleList } from "@/lib/types";

type PageProps = { params: Promise<{ slug: string }> };

const getArticle = cache(async (slug: string) => serverApiRequest<Article>(`/articles/${slug}`, { next: { revalidate: 300 } }));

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

  const description = cleanText(article.summary, `Bài viết kiến thức sức khỏe: ${article.title}`);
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
      <ArticleView
        article={article}
        progress={<ReadingProgress targetId="noi-dung-bai-viet" />}
        tools={
          <div className="flex flex-wrap items-center gap-2">
            <ListenButton look="article" id={`article:${article.slug}`} text={articleSpeechText(article.title, article.content)} />
            <SummarizeWithKun slug={article.slug} />
          </div>
        }
        related={
          <Suspense fallback={null}>
            <RelatedArticles article={article} />
          </Suspense>
        }
        askKun={
          <AskKunButton label="Hỏi Kun về bài này" start={{
            type: "ASK_QUESTION",
            label: "Hỏi Kun về bài này",
            payload: { question: `Giải thích thêm nội dung trong bài viết “${article.title}”.` },
          }} />
        }
      />
    </main>
  );
}
