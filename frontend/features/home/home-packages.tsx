import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import type { HomePageSectionConfig, MedicalPackage } from "@/lib/types";
import { HomeSectionHeading, Skeleton } from "./home-parts";
import styles from "./home-sections.module.css";

const SHOWN_ITEMS = 3;

function PackageTile({ item, highlight }: { item: MedicalPackage; highlight: boolean }) {
  const names = (item.items || []).filter(entry => entry.included).map(entry => entry.name);
  const rest = names.length - SHOWN_ITEMS;
  return <article className={`${styles.card} ${styles.packageCard}`}>
    {highlight ? <p className={styles.popular}>Nổi bật</p> : null}
    <h3>{item.name}</h3>
    <p className={styles.packagePrice}>{formatCurrency(item.finalPrice)}</p>
    <p className={styles.muted}>Đã gồm khám bác sĩ và phí dịch vụ</p>
    <p className={styles.packageItems}>{names.length ? `${names.slice(0, SHOWN_ITEMS).join(", ")}${rest > 0 ? ` và ${rest} mục khác` : ""}` : item.summary || item.description}</p>
    <div className={styles.packageFoot}>
      <span className={styles.muted}>{item.isBHYTSupport ? "Có hỗ trợ BHYT" : ""}</span>
      <Link prefetch={false} href={`/goi-kham/${item.slug || item.id}`} aria-label={`Xem gói: ${item.name}`}>Xem gói</Link>
    </div>
  </article>;
}

export function PackagesSection({ packages, config, loading }: { packages: MedicalPackage[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !packages.length) return null;
  // Gói nào cũng nổi bật thì nhãn không còn giúp chọn, nên chỉ gắn khi có gói không nổi bật để so.
  const mixed = packages.some(item => !item.isPopular);
  return <section id="goi-kham" aria-labelledby="packages-title" className={styles.section}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="packages-title" title={config?.title || "Gói khám"} description={config?.description || "Chi phí và hạng mục hiển thị trước khi đặt."} href="/goi-kham" linkLabel="Tất cả gói khám" />
      {loading ? <Skeleton /> : <ul className={styles.cardGrid} data-reveal-group="rise">{packages.map(item => <li key={item.id}><PackageTile item={item} highlight={mixed && item.isPopular} /></li>)}</ul>}
    </div>
  </section>;
}
