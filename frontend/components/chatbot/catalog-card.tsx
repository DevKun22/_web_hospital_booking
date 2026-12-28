import { ShieldCheck } from "lucide-react";
import { TopicMark } from "@/components/public/topic-mark";
import { RatingStar } from "@/components/ui/rating-star";
import Link from "next/link";
import { EntityMark } from "@/components/public/entity-mark";
import { SmartImage } from "@/components/ui/smart-image";
import { formatChatbotDate } from "@/lib/chatbot-ui";
import { formatCurrency } from "@/lib/format";
import { getPublicDoctorPath } from "@/lib/public-routes";
import type { ChatbotResultItem, ChatbotSuggestedAction } from "@/lib/types";

export type CatalogItem = Extract<ChatbotResultItem, { type: "department" | "package" | "doctor" | "article" }>;

type CardView = {
  name: string;
  image?: string | null;
  portrait?: boolean;
  rating?: { average: number; count: number } | null;
  /** Các dòng thông tin; dữ liệu thiếu thì bỏ hẳn, không ghi thay bằng chữ khác. */
  lines: string[];
  reviewed?: string | null;
  price?: string;
  href: string;
  viewLabel: string;
  action: ChatbotSuggestedAction;
  actionLabel: string;
};

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" · ");

const viewOf = (item: CatalogItem): CardView => {
  switch (item.type) {
    case "doctor": {
      const name = `${item.title || ""} ${item.fullName}`.trim();
      return {
        name,
        image: item.avatar,
        portrait: true,
        rating: item.rating,
        lines: [join(item.experience ? `${item.experience} năm kinh nghiệm` : null, item.departmentName), item.expertise?.length ? item.expertise.join(", ") : item.specialization || ""],
        price: `Phí khám ${formatCurrency(item.consultationFee)}`,
        href: getPublicDoctorPath({ id: item.id, slug: item.slug || "" }),
        viewLabel: "Xem hồ sơ",
        action: { type: "VIEW_DOCTOR", label: name, payload: { doctorId: item.id, departmentId: item.departmentId } },
        actionLabel: "Chọn bác sĩ",
      };
    }
    case "package":
      return {
        name: item.name,
        image: item.image,
        lines: [item.departmentName || "", join(item.itemCount ? `${item.itemCount} hạng mục` : null, item.resultTime ? `Kết quả: ${item.resultTime}` : null, item.supportsInsurance && "Hỗ trợ BHYT")],
        price: formatCurrency(item.finalPrice),
        href: item.slug ? `/goi-kham/${encodeURIComponent(item.slug)}` : "/goi-kham",
        viewLabel: "Xem gói",
        action: { type: "VIEW_PACKAGE", label: item.name, payload: { packageId: item.id, packageSlug: item.slug, departmentId: item.departmentId } },
        actionLabel: "Chọn gói khám",
      };
    case "department":
      return {
        name: item.name,
        image: item.image,
        rating: item.rating,
        lines: [join(item.doctorCount ? `${item.doctorCount} bác sĩ` : null, item.packageCount ? `${item.packageCount} gói khám` : null), item.description || ""],
        price: item.minFee ? `Phí khám từ ${formatCurrency(item.minFee)}` : undefined,
        href: item.slug ? `/chuyen-khoa/${encodeURIComponent(item.slug)}` : "/chuyen-khoa",
        viewLabel: "Xem khoa",
        action: { type: "VIEW_DEPARTMENT", label: item.name, payload: { departmentId: item.id, departmentSlug: item.slug } },
        actionLabel: "Chọn khoa",
      };
    case "article":
      return {
        name: item.name,
        image: item.image,
        lines: [join(item.category, item.publishedAt ? formatChatbotDate(item.publishedAt) : null, item.departmentName)],
        reviewed: item.reviewerName,
        href: `/kien-thuc/${encodeURIComponent(item.slug)}`,
        viewLabel: "Đọc bài",
        action: { type: "SUMMARIZE_ARTICLE", label: `Tóm tắt bài "${item.name}"`, payload: { articleSlug: item.slug } },
        actionLabel: "Tóm tắt",
      };
  }
};

/** Thẻ bác sĩ, gói khám, chuyên khoa và bài viết trong khung chat: cùng một bố cục, một nút xem trang và một nút chọn. */
export function CatalogCard({ item, disabled, onAction }: { item: CatalogItem; disabled?: boolean; onAction: (action: ChatbotSuggestedAction) => void }) {
  const view = viewOf(item);
  const lines = view.lines.filter(Boolean);
  return (
    <article className="kun-pop rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5">
      <div className="flex gap-2.5">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md">
          {view.image ? (
            <SmartImage src={view.image} widths={[80, 160]} sizes="56px" alt="" width={56} height={56} className={`h-full w-full object-cover ${view.portrait ? "object-top" : ""}`} />
          ) : item.type === "package" || item.type === "article" ? (
            <TopicMark kind={item.type} topic={item.type === "article" ? item.category : item.departmentName} />
          ) : (
            <EntityMark name={item.type === "doctor" ? item.fullName : view.name} className="text-base" />
          )}
        </div>
        <div className="min-w-0 flex-1 text-xs leading-5 text-[var(--text-muted)]">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-[var(--foreground)]">{view.name}</p>
          {view.rating?.count ? (
            <p>
              <RatingStar />
              <b className="font-semibold text-[var(--foreground)]">{view.rating.average.toFixed(1).replace(".", ",")}</b>
              <span className="sr-only"> sao</span> ({view.rating.count} đánh giá)
            </p>
          ) : null}
          {lines.map((line) => (
            <p key={line} className="line-clamp-2">{line}</p>
          ))}
          {view.reviewed ? (
            <p className="text-[var(--public-success)]">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5 -translate-y-px" aria-hidden="true" />
              {view.reviewed} duyệt
            </p>
          ) : null}
          {view.price ? <p className="font-semibold tabular-nums text-[var(--primary)]">{view.price}</p> : null}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs font-semibold">
        <Link href={view.href} aria-label={`${view.viewLabel}: ${view.name}`} className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--primary)] px-2 text-[var(--primary)] hover:bg-[var(--primary-soft)]">
          {view.viewLabel}
        </Link>
        <button type="button" disabled={disabled} onClick={() => onAction(view.action)} aria-label={`${view.actionLabel}: ${view.name}`} className="min-h-11 rounded-md bg-[var(--primary)] px-2 text-white transition hover:brightness-95 disabled:opacity-60">
          {view.actionLabel}
        </button>
      </div>
    </article>
  );
}
