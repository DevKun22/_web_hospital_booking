import Link from "next/link";
import { ArrowRight, BookOpen, ShieldCheck } from "lucide-react";
import { SmartImage } from "@/components/ui/smart-image";
import type { ArticleSummary, HomePageSectionConfig, PublicArticleList } from "@/lib/types";
import { HomeSectionHeading } from "./home-parts";
import styles from "./home-sections.module.css";

function ArticleMedia({ article, lead }: { article: ArticleSummary; lead: boolean }) {
  return <div className={lead ? styles.leadCover : styles.articleThumb}>
    {article.coverImage ? <SmartImage src={article.coverImage} widths={lead ? [480, 800, 1200] : [160, 320]}
      sizes={lead ? "(max-width: 767px) 90vw, 45vw" : "96px"} alt="" width={lead ? 800 : 160} height={lead ? 450 : 160} />
      : <><BookOpen strokeWidth={1} aria-hidden="true" />{lead ? <span>{article.category || "Kiến thức sức khỏe"}</span> : null}</>}
  </div>;
}

function ArticleTile({ article, lead = false }: { article: ArticleSummary; lead?: boolean }) {
  const published = article.publishedAt || article.reviewedAt;
  const date = published ? new Date(published).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";
  const href = `/kien-thuc/${article.slug}`;
  return <article className={lead ? styles.leadArticle : styles.sideArticle}>
    <Link prefetch={false} href={href} aria-label={`Đọc bài: ${article.title}`}><ArticleMedia article={article} lead={lead} /></Link>
    <div className={lead ? styles.cardBody : styles.articleCopy}>
      <p className={styles.kicker}>{article.category || "Kiến thức sức khỏe"}</p>
      <h3><Link href={href}>{article.title}</Link></h3>
      {lead && article.summary ? <p className={styles.muted}>{article.summary}</p> : null}
      <div className={styles.articleMeta}>
        {date ? <time dateTime={published!}>{date}</time> : null}
        {article.reviewerName ? <span><ShieldCheck size={14} aria-hidden="true" />Duyệt: {article.reviewerName}</span> : null}
      </div>
      <Link prefetch={false} href={href} className={styles.textLink} aria-label={`Đọc tiếp: ${article.title}`}>{lead ? "Đọc bài viết" : "Đọc tiếp"}<ArrowRight size={16} aria-hidden="true" /></Link>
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
      <div className={side.length ? styles.editorial : styles.singleArticle}>
        <ArticleTile article={lead} lead />
        {side.length ? <ul className={styles.articleList}>{side.map(article => <li key={article.id}><ArticleTile article={article} /></li>)}</ul> : null}
      </div>
    </div>
  </section>;
}
