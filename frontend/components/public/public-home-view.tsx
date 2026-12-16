"use client";

import { DeferredChatbot } from "@/components/chatbot/deferred-chatbot";
import { Fragment, type ReactNode } from "react";
import { BackToTopButton } from "@/components/public/back-to-top-button";
import { HomeMotion } from "@/components/public/home-motion";
import { PublicBottomNav } from "@/components/public/public-bottom-nav";
import { PublicSiteFooter } from "@/components/public/public-site-footer";
import { PublicSiteHeader } from "@/components/public/public-site-header";
import { HomeArticles } from "@/features/home/home-articles";
import { HomeHero } from "@/features/home/home-hero";
import { DepartmentsSection } from "@/features/home/home-departments";
import { PackagesSection } from "@/features/home/home-packages";
import { DoctorsSection, Partners, SupportSection } from "@/features/home/home-sections";
import { HomeProcess } from "@/components/public/home-process";
import type { PublicArticleList } from "@/lib/types";
import type { PublicHomeData } from "./public-home-types";

type PublicHomeViewProps = {
  data: PublicHomeData;
  loading: boolean;
  error: string;
  /** Bài viết mới nhất, tải trên máy chủ cùng trang; null khi chưa tải được. */
  articles?: PublicArticleList | null;
  onRetry?: () => void;
  retrying?: boolean;
};

type Block = { key: string; node: ReactNode };

// Trang chủ: thông báo, đầu trang, lối tắt, rồi các mục theo cấu hình quản trị (bật/tắt, tiêu đề, số lượng).
export function PublicHomeView({ data, loading, error, articles, onRetry, retrying }: PublicHomeViewProps) {
  const config = data.homeConfig;
  const sections = config?.sections;
  const limit = (value: number | undefined, fallback: number) => (value && value > 0 ? value : fallback);
  const on = (section: { enabled?: boolean } | undefined) => section?.enabled !== false;

  // Giữ điều kiện bật/tắt và giới hạn do quản trị cấu hình khi sắp xếp các mục.
  const blocks: Block[] = [];
  if (on(sections?.departments) && (loading || data.departments.length)) {
    blocks.push({ key: "departments", node: <DepartmentsSection departments={data.departments.slice(0, limit(sections?.departments.limit, 8))} config={sections?.departments} loading={loading} /> });
  }
  if (on(sections?.doctors) && (loading || data.doctors.length)) {
    blocks.push({ key: "doctors", node: <DoctorsSection doctors={data.doctors.slice(0, limit(sections?.doctors.limit, 6))} config={sections?.doctors} loading={loading} /> });
  }
  if (on(sections?.packages) && (loading || data.packages.length)) {
    blocks.push({ key: "packages", node: <PackagesSection packages={data.packages.slice(0, limit(sections?.packages.limit, 3))} config={sections?.packages} loading={loading} /> });
  }
  if (on(sections?.serviceHub)) blocks.push({ key: "process", node: <HomeProcess /> });
  if (articles?.items?.length) blocks.push({ key: "articles", node: <HomeArticles articles={articles} /> });
  if (data.faqs.length) blocks.push({ key: "faq", node: <SupportSection faqs={data.faqs} /> });
  if (on(sections?.partners) && data.partnerBanners.length) blocks.push({ key: "partners", node: <Partners banners={data.partnerBanners.slice(0, limit(sections?.partners.limit, 12))} config={sections?.partners} /> });

  return (
    <main id="main-content" tabIndex={-1} className="public-site public-has-bottom-nav min-h-screen bg-[var(--public-surface)] text-[var(--public-ink)]">
      <a className="ui-skip-link" href="#home-content">Bỏ qua điều hướng</a>
      <PublicSiteHeader settings={data.settings} />

      <div id="home-content" tabIndex={-1}>
        <HomeMotion />
        {error ? (
          <div className="ui-container pt-4">
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--public-danger)] bg-[var(--public-danger-soft)] p-4 text-sm text-[var(--public-danger)]"><p>Chưa cập nhật được thông tin dịch vụ. Vui lòng thử lại trước khi chọn lịch khám.</p>{onRetry ? <button type="button" disabled={retrying} onClick={onRetry} className="min-h-11 rounded-lg border border-current px-4 font-semibold disabled:opacity-60">{retrying ? "Đang thử lại…" : "Thử lại"}</button> : null}</div>
          </div>
        ) : null}

        <HomeHero data={data} />
        {blocks.map((block) => <Fragment key={block.key}>{block.node}</Fragment>)}
      </div>

      <PublicSiteFooter settings={data.settings} />
      <BackToTopButton />
      <DeferredChatbot />
      <PublicBottomNav />
    </main>
  );
}
