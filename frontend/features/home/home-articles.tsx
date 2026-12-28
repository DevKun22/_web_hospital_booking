import Link from "next/link";
import { TopicMark } from "@/components/public/topic-mark";
import { ShieldCheck } from "lucide-react";
import { SmartImage } from "@/components/ui/smart-image";
import type { ArticleSummary, HomePageSectionConfig, PublicArticleList } from "@/lib/types";
import { HomeSectionHeading } from "./home-parts";
import styles from "./home-sections.module.css";

// Bài chưa có ảnh thì hiện biểu tượng theo chủ đề. Bấm chỗ nào trong thẻ cũng mở bài.
function ArticleTile({ article, lead = false }: { article: ArticleSummary; lead?: boolean }) {
  const published = article.publishedAt || article.reviewedAt;
  const date = published ? new Date(published).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";
  const category = article.category || "Kiến thức sức khỏe";
  return <article className={`${styles.card} ${lead ? styles.leadArticle : styles.sideArticle}`}>
    <div className={lead ? styles.leadCover : styles.articleThumb} data-image={Boolean(article.coverImage)}>
      {article.coverImage ? <SmartImage src={article.coverImage} widths={lead ? [480, 800, 1200] : [160, 320]} sizes={lead ? "(max-width: 767px) 90vw, 45vw" : "72px"} alt="" width={lead ? 800 : 160} height={lead ? 450 : 160} /> : <TopicMark kind="article" topic={article.category} iconClassName={lead ? "h-14 w-14" : "h-7 w-7"} />}
    </div>
    <div className={styles.articleCopy}>
      {lead ? <p className={styles.kicker}>{category}</p> : null}
      <h3><Link prefetch={false} href={`/kien-thuc/${article.slug}`}>{article.title}</Link></h3>
      {lead && article.summary ? <p className={styles.muted}>{article.summary}</p> : null}
      <p className={styles.articleMeta}>
        {lead ? null : <span>{category}</span>}
        {date ? <time dateTime={published!}>{date}</time> : null}
        {lead && article.reviewerName ? <span><ShieldCheck size={14} aria-hidden="true" />Duyệt: {article.reviewerName}</span> : null}
      </p>
    </div>
  </article>;
}

export function HomeArticles({ articles, categories, config }: { articles: ArticleSummary[]; categories: PublicArticleList["categories"]; config?: HomePageSectionConfig }) {
  const [lead, ...side] = articles;
  if (!lead) return null;
  return <section id="kien-thuc" aria-labelledby="articles-title" className={`${styles.section} ${styles.canvas}`}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="articles-title" title={config?.title || "Kiến thức sức khỏe"}
        description={config?.description || "Thông tin hữu ích để chủ động chăm sóc bản thân."} href="/kien-thuc" linkLabel="Tất cả bài viết" />
      {categories.length ? <nav aria-label="Danh mục bài viết" className={styles.articleCategories}>
        {categories.slice(0, 5).map(item => <Link prefetch={false} key={item.name} href={`/kien-thuc?category=${encodeURIComponent(item.name)}`}>{item.name}</Link>)}
      </nav> : null}
      <div className={side.length ? styles.editorial : styles.singleArticle} data-reveal-group="rise">
        <div><ArticleTile article={lead} lead /></div>
        {side.length ? <ul className={styles.articleList}>{side.map(article => <li key={article.id}><ArticleTile article={article} /></li>)}</ul> : null}
      </div>
    </div>
  </section>;
}
