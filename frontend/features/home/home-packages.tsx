import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import type { HomePageSectionConfig, MedicalPackage } from "@/lib/types";
import { HomeSectionHeading, Skeleton } from "./home-parts";
import styles from "./home-sections.module.css";

function PackageTile({ item }: { item: MedicalPackage }) {
  const included = (item.items || []).filter(entry => entry.included);
  return <article className={`${styles.packageCard} ${item.isPopular ? styles.packageFocus : ""}`}>
    {item.isPopular ? <p className={styles.popular}>Nổi bật</p> : null}
    <div className={styles.cardBody}>
      <p className={styles.kicker}>{item.department?.name || "Gói khám sức khỏe"}</p>
      <h3>{item.name}</h3>
      <p className={styles.muted}>{item.summary || item.audience?.join(" · ") || item.description}</p>
      <p className={styles.packagePrice}>{formatCurrency(item.finalPrice)}<span>dự kiến</span></p>
      {included.length ? <>
        <p className={styles.includes}>Hạng mục tiêu biểu</p>
        <ul aria-label={`Hạng mục của ${item.name}`}>
          {included.slice(0, 3).map(entry => <li key={entry.id}><Check size={15} aria-hidden="true" /><span>{entry.name}</span></li>)}
          {included.length > 3 ? <li className={styles.muted}>Và {included.length - 3} hạng mục khác</li> : null}
        </ul>
      </> : null}
      {item.resultTime ? <p className={styles.packageNote}>Kết quả: {item.resultTime}</p> : null}
      {item.isBHYTSupport ? <p className={styles.packageNote}>Có hỗ trợ BHYT · Xem điều kiện trong gói</p> : null}
      <Link prefetch={false} href={`/goi-kham/${item.slug || item.id}`} aria-label={`Xem hạng mục và chi phí: ${item.name}`}
        className={`${styles.action} ${item.isPopular ? "" : styles.secondary}`}>Xem chi tiết gói<ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
  </article>;
}

export function PackagesSection({ packages, config, loading }: { packages: MedicalPackage[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !packages.length) return null;
  return <section id="goi-kham" aria-labelledby="packages-title" className={styles.section}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="packages-title" eyebrow={config?.eyebrow}
        title={config?.title || "Gói khám sức khỏe"} description={config?.description || "Thông tin rõ ràng để chọn gói theo nhu cầu."}
        href="/goi-kham" linkLabel="Tất cả gói khám" />
      {loading ? <Skeleton /> : <ul className={styles.packageGrid}>{packages.map(item => <li key={item.id}><PackageTile item={item} /></li>)}</ul>}
    </div>
  </section>;
}
