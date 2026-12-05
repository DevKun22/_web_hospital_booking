import Link from "next/link";
import { SectionTitle, Skeleton } from "@/features/home/home-parts";
import { formatCurrency } from "@/lib/format";
import type { HomePageSectionConfig, MedicalPackage } from "@/lib/types";

// Gói khám ở trang chủ: ba thẻ đứng ngang hàng, giá nổi bật; chỉ một thẻ được làm nổi (gói được đánh dấu "nổi bật" đầu tiên, không có thì gói đầu).
// Chỉ hiện hạng mục, thời gian trả kết quả, BHYT khi gói có dữ liệu đó; không có giá gốc nên không hiện giảm giá.
const CARD_ORDER = ["lg:order-2", "lg:order-1", "lg:order-3"];

function PackageTile({ item, featured, className }: { item: MedicalPackage; featured: boolean; className: string }) {
  const included = (item.items || []).filter((entry) => entry.included).length;
  const tags = [item.department?.name, item.isBHYTSupport ? "BHYT" : ""].filter(Boolean).join(" · ");
  return (
    <li className={className}>
      <article className={`group relative flex h-full flex-col rounded-2xl bg-[var(--public-surface)] p-4 sm:p-5 ${featured ? "border-2 border-[var(--public-primary)] shadow-lg" : "border border-[var(--public-border)]"}`}>
        {featured ? <p className="absolute -top-3 left-4 rounded-full bg-[var(--public-solid)] px-3 py-0.5 text-xs font-semibold text-white">Nổi bật</p> : null}
        {tags ? <p className="text-sm text-[var(--public-muted)]">{tags}</p> : null}
        <h3 className="mt-1 text-lg font-semibold leading-snug text-[var(--public-ink)]">{item.name}</h3>
        <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--public-primary-dark)]">{formatCurrency(item.finalPrice)}</p>
        {included ? <p className="mt-2 text-sm text-[var(--public-text-soft)]">{included} hạng mục</p> : null}
        {item.resultTime ? <p className="line-clamp-2 text-sm text-[var(--public-muted)]">Kết quả: {item.resultTime}</p> : null}
        <div className="mt-auto pt-4">
          <Link href={`/goi-kham/${item.slug || item.id}`} aria-label={`Xem gói: ${item.name}`} className={`${featured ? "public-button-primary" : "public-button-secondary"} inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold after:absolute after:inset-0`}>
            Xem gói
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
    <section id="packages" aria-labelledby="packages-title" className="scroll-mt-24 bg-[linear-gradient(180deg,var(--public-canvas)_0%,var(--public-primary-soft)_100%)]">
      <div className="ui-container py-6 sm:py-14">
        <SectionTitle id="packages-title" title={config?.title || "Gói khám"} description={config?.description || "Chi phí và hạng mục hiển thị trước khi đặt."} href="/goi-kham" linkLabel="Xem tất cả" />
        <div className="mt-6 sm:mt-8">
          {loading ? (
            <Skeleton />
          ) : (
            <ul className="grid gap-5 lg:grid-cols-3 lg:gap-4">
              {shown.map((item, index) => <PackageTile key={item.id} item={item} featured={index === 0} className={shown.length === 3 ? CARD_ORDER[index] : ""} />)}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
