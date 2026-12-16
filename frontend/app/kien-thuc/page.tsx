import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { ArticleEntityCard } from "@/components/public/entity-cards";
import { CatalogHeader, CatalogStatusLinks } from "@/components/public/catalog-parts";
import { chipClass, FLAT_SEARCH_BUTTON_CLASS, FLAT_SEARCH_INPUT_CLASS } from "@/components/public/chip-styles";
import { serverApiRequest } from "@/lib/server-api";
import { buildCollectionPageJsonLd, jsonLdString } from "@/lib/seo";
import type { PublicArticleList } from "@/lib/types";
import { positivePage } from "@/lib/catalog-navigation";
import { RetryCatalogButton } from "@/components/public/retry-catalog-button";

type PageProps = { searchParams: Promise<{ category?: string; page?: string; q?: string }> };

const pageJsonLd = buildCollectionPageJsonLd({
  name: "Kiến thức sức khỏe",
  description: "Bài viết kiến thức sức khỏe do đội ngũ bác sĩ biên soạn và duyệt.",
  path: "/kien-thuc",
});

const hrefFor = (params: { category?: string; q?: string; page?: number }) => {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.q) query.set("q", params.q);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const text = query.toString();
  return `/kien-thuc${text ? `?${text}` : ""}`;
};

export default async function KnowledgePage({ searchParams }: PageProps) {
  const { category, q, page: rawPage } = await searchParams;
  const page = positivePage(rawPage);

  let data: PublicArticleList | null = null;
  try {
    data = await serverApiRequest<PublicArticleList>("/articles", {
      query: { category, q, page, limit: 12 },
      next: { revalidate: 300 },
    });
  } catch {
    data = null;
  }

  return (
    <main className="min-h-screen bg-[var(--public-canvas)] text-[var(--public-ink)]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(pageJsonLd) }} />
      <CatalogHeader brand current="Kiến thức sức khỏe" title="Kiến thức sức khỏe" description="Bài viết do bác sĩ biên soạn, chỉ để tham khảo, không thay tư vấn của bác sĩ.">
        <div className="space-y-3">
          <form action="/kien-thuc" method="get" role="search" className="max-w-xl">
            {category ? <input type="hidden" name="category" value={category} /> : null}
            <label className="relative block">
              <span className="sr-only">Tìm bài viết</span>
              <input name="q" defaultValue={q} placeholder="Tìm bài viết" autoComplete="off" enterKeyHint="search" className={FLAT_SEARCH_INPUT_CLASS} />
              <button type="submit" aria-label="Tìm kiếm" className={FLAT_SEARCH_BUTTON_CLASS}>
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </label>
          </form>
          {data?.categories.length ? (
            <><nav aria-label="Danh mục bài viết — số trong ngoặc là tổng toàn chuyên mục" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
              <Link href={hrefFor({ q })} aria-current={!category ? "true" : undefined} className={chipClass(!category)}>Tất cả</Link>
              {data.categories.map((item) => (
                <Link key={item.name} href={hrefFor({ category: item.name, q })} aria-current={category === item.name ? "true" : undefined} className={chipClass(category === item.name)}>
                  {item.name} ({item.count})<span className="sr-only"> bài viết toàn chuyên mục</span>
                </Link>
              ))}
              {q || category ? <Link href="/kien-thuc" className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-white underline underline-offset-4">Xóa lọc</Link> : null}
            </nav><p className="text-xs text-white/90">Số trong ngoặc là tổng bài viết toàn chuyên mục.</p></>
          ) : null}
        </div>
      </CatalogHeader>

      {data ? (
        <CatalogStatusLinks
          status={`${data.pagination.total} bài viết`}
          chips={[
            ...(q ? [{ key: "q", label: `“${q}”`, href: hrefFor({ category }) }] : []),
            ...(category ? [{ key: "category", label: category, href: hrefFor({ q }) }] : []),
          ]}
          resetHref="/kien-thuc"
        />
      ) : null}

      <section className="ui-container py-6 sm:py-8">
        {!data ? (
          <div className="rounded-lg border border-dashed border-[var(--public-border)] p-6 text-sm text-[var(--public-muted)]" role="alert"><p>Chưa tải được danh sách bài viết.</p><RetryCatalogButton /></div>
        ) : data.items.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.items.map((article, index) => <li key={article.id} style={{ "--i": index } as React.CSSProperties} className="catalog-rise"><ArticleEntityCard article={article} /></li>)}
          </ul>
        ) : data.pagination.total > 0 && page > data.pagination.totalPages ? (
          <p className="rounded-lg border border-dashed border-[var(--public-border)] p-6 text-sm text-[var(--public-muted)]">Trang này không còn kết quả. <Link href={hrefFor({ category, q })} className="inline-flex min-h-11 items-center font-semibold text-[var(--public-primary)] underline">Về trang đầu</Link></p>
        ) : (
          <p className="rounded-lg border border-dashed border-[var(--public-border)] p-6 text-sm text-[var(--public-muted)]">
            {q || category ? "Chưa có bài viết phù hợp. Bạn thử từ khóa hoặc danh mục khác." : "Các bài viết kiến thức sức khỏe sẽ sớm được cập nhật."}
          </p>
        )}

        {data && data.pagination.totalPages > 1 ? (
          <nav aria-label="Phân trang" className="mt-8 flex items-center justify-center gap-3 text-sm">
            {page > 1 ? <Link href={hrefFor({ category, q, page: page - 1 })} aria-label="Trang trước" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--public-border)] bg-[var(--public-surface)] hover:border-[var(--public-primary)]"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></Link> : null}
            <span className="text-[var(--public-muted)]">{page > data.pagination.totalPages ? "Trang không hợp lệ" : `Trang ${page}/${data.pagination.totalPages}`}</span>
            {page < data.pagination.totalPages ? <Link href={hrefFor({ category, q, page: page + 1 })} aria-label="Trang sau" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--public-border)] bg-[var(--public-surface)] hover:border-[var(--public-primary)]"><ChevronRight className="h-4 w-4" aria-hidden="true" /></Link> : null}
          </nav>
        ) : null}
      </section>
    </main>
  );
}
