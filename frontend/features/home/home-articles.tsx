import Link from "next/link";
import { HomeCard } from "@/features/home/home-card";
import { SectionTitle } from "@/features/home/home-sections";
import type { PublicArticleList } from "@/lib/types";

const MAX_CATEGORIES = 5;
const MAX_ARTICLES = 4;

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleDateString("vi-VN") : "");

// Mục kiến thức sức khỏe ở trang chủ: các bài mới nhất dùng chung khung thẻ với chuyên khoa, bác sĩ, gói khám (ảnh bìa, nhãn danh mục, tiêu đề,
// bác sĩ duyệt và ngày, nút Đọc bài). Nhờ Kun tóm tắt nằm ở trang bài viết. Dữ liệu tải trên máy chủ cùng trang; chưa có bài nào được xuất bản thì ẩn hẳn mục.
export function HomeArticles({ articles }: { articles: PublicArticleList | null | undefined }) {
  const items = (articles?.items ?? []).slice(0, MAX_ARTICLES);
  if (!items.length) return null;
  const categories = (articles?.categories ?? []).slice(0, MAX_CATEGORIES);

  return (
    <section id="kien-thuc" aria-labelledby="articles-title" className="scroll-mt-32 bg-[var(--public-surface)]">
      <div className="ui-container py-6 sm:py-14">
        <SectionTitle id="articles-title" title="Kiến thức sức khỏe" description="Bài viết do bác sĩ biên soạn và duyệt, để bạn tham khảo trước khi đi khám." href="/kien-thuc" linkLabel="Xem tất cả" />

        {categories.length ? (
          <nav aria-label="Danh mục bài viết" className="mt-5 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pr-10 max-sm:[mask-image:linear-gradient(to_right,#000_88%,transparent)] max-sm:[scrollbar-width:none] sm:mt-5 sm:flex-wrap">
            {categories.map((item) => (
              <Link
                key={item.name}
                href={`/kien-thuc?category=${encodeURIComponent(item.name)}`}
                className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-[var(--public-border)] px-3.5 text-sm text-[var(--public-text-soft)] transition hover:border-[var(--public-primary)] hover:text-[var(--public-primary)]"
              >
                {item.name}
              </Link>
            ))}
          </nav>
        ) : null}

        <ul data-reveal-group="up" className="m-hscroll mt-4 sm:mt-6 sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          {items.map((article, index) => (
            <li key={article.id}>
              <HomeCard
                href={`/kien-thuc/${article.slug}`}
                title={article.title}
                image={article.coverImage}
                tag={article.category || "Kiến thức sức khỏe"}
                meta={formatDate(article.publishedAt ?? article.reviewedAt)}
                subline={article.reviewerName ? `${article.reviewerName} duyệt` : null}
                lead={index === 0}
                summary={article.summary}
                cta={{ label: "Đọc bài" }}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
