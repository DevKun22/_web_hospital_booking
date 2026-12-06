import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { SectionTitle, Skeleton } from "@/features/home/home-parts";
import { formatCurrency } from "@/lib/format";
import type { HomePageSectionConfig, MedicalPackage } from "@/lib/types";

// Gói khám ở trang chủ: ba thẻ đứng ngang hàng, giá nổi bật; chỉ một thẻ được làm nổi (gói được đánh dấu "nổi bật" đầu tiên, không có thì gói đầu)
// và nằm giữa, nâng cao hơn, có viền và nền nhấn màu. Rê chuột: thẻ nâng lên, bóng đậm hơn, vạch màu chạy ngang, mũi tên trượt.
// Chỉ hiện hạng mục, thời gian trả kết quả, BHYT khi gói có dữ liệu đó; không có giá gốc nên không hiện giảm giá.
const CARD_ORDER = ["lg:order-2", "lg:order-1", "lg:order-3"];
const SHOWN_ITEMS = 3;

function PackageTile({ item, featured, className, index }: { item: MedicalPackage; featured: boolean; className: string; index: number }) {
  const included = (item.items || []).filter((entry) => entry.included);
  const tags = [item.department?.name, item.isBHYTSupport ? "BHYT" : ""].filter(Boolean).join(" · ");
  return (
    <li className={className} style={{ "--i": index } as React.CSSProperties}>
      <article className={`group relative flex h-full flex-col rounded-2xl p-4 transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-xl motion-reduce:transform-none motion-reduce:transition-none sm:p-5 ${featured ? "border-2 border-[var(--public-primary)] bg-[var(--public-primary-soft)] shadow-lg lg:-translate-y-3 lg:pb-7 lg:hover:-translate-y-5" : "border border-[var(--public-border)] bg-[var(--public-surface)] hover:border-[var(--public-primary)]"}`}>
        {featured ? <p className="absolute -top-3 left-4 rounded-full bg-[var(--public-solid)] px-3 py-0.5 text-xs font-semibold text-white">Nổi bật</p> : null}
        {tags ? <p className="text-sm text-[var(--public-muted)]">{tags}</p> : null}
        <h3 className="mt-1 text-lg font-semibold leading-snug text-[var(--public-ink)]">{item.name}</h3>
        <p className={`mt-2 font-bold tabular-nums text-[var(--public-primary-dark)] ${featured ? "text-3xl" : "text-2xl"}`}>{formatCurrency(item.finalPrice)}</p>
        {included.length ? (
          <ul className="mt-3 space-y-1 text-sm text-[var(--public-text-soft)]" aria-label={`${included.length} hạng mục`}>
            {included.slice(0, SHOWN_ITEMS).map((entry) => (
              <li key={entry.id} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--public-success)]" aria-hidden="true" />
                <span className="line-clamp-1">{entry.name}</span>
              </li>
            ))}
            {included.length > SHOWN_ITEMS ? <li className="pl-6 text-[var(--public-muted)]">và {included.length - SHOWN_ITEMS} hạng mục khác</li> : null}
          </ul>
        ) : null}
        {item.resultTime ? <p className="mt-2 line-clamp-2 text-sm text-[var(--public-muted)]">Kết quả: {item.resultTime}</p> : null}
        <div className="mt-auto pt-4">
          <span aria-hidden="true" className="mb-3 block h-0.5 origin-left scale-x-0 bg-[var(--public-primary)] transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none" />
          <Link prefetch={false} href={`/goi-kham/${item.slug || item.id}`} aria-label={`Xem gói: ${item.name}`} className={`${featured ? "public-button-primary" : "public-button-secondary"} inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold after:absolute after:inset-0`}>
            Xem gói
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        </div>
      </article>
    </li>
  );
}

export function PackagesSection({ packages, config, loading }: { packages: MedicalPackage[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !packages.length) return null;
  const featured = packages.find((item) => item.isPopular) ?? packages[0];
  const shown = featured ? [featured, ...packages.filter((item) => item.id !== featured.id)].slice(0, 3) : [];
  return (
    <section id="goi-kham" aria-labelledby="packages-title" className="bg-[linear-gradient(180deg,var(--public-canvas)_0%,var(--public-primary-soft)_100%)]">
      <div className="ui-container py-6 sm:py-14">
        <SectionTitle id="packages-title" title={config?.title || "Gói khám"} description={config?.description || "Chi phí và hạng mục hiển thị trước khi đặt."} href="/goi-kham" linkLabel="Xem tất cả" />
        <div className="mt-6 sm:mt-10">
          {loading ? (
            <Skeleton />
          ) : (
            <ul data-reveal-group="rise" className="grid gap-5 lg:grid-cols-3 lg:gap-4">
              {shown.map((item, index) => <PackageTile key={item.id} item={item} featured={index === 0} index={index} className={shown.length === 3 ? CARD_ORDER[index] : ""} />)}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
