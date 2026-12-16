import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import type { HomePageSectionConfig, MedicalPackage } from "@/lib/types";
import { HomeSectionHeading, HomeSpecialtyIcon, Skeleton } from "./home-parts";
import styles from "./home-sections.module.css";

function PackageTile({ item }: { item: MedicalPackage }) {
  const included = (item.items || []).filter(entry => entry.included);
  return <article className={`${styles.packageCard} ${item.isPopular ? styles.packageFocus : ""}`}>
    <div className={styles.packageTop}><HomeSpecialtyIcon name={item.department?.name || ""} /><p>{item.department?.name || "Gói khám"}</p></div>
    <div className={styles.cardBody}>
      <h3>{item.name}</h3>
      {item.isPopular ? <p className={styles.popular}>Nổi bật</p> : null}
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
        className={`${styles.action} ${item.isPopular ? "" : styles.secondary}`}>Xem hạng mục và chi phí<ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
  </article>;
}

export function PackagesSection({ packages, config, loading }: { packages: MedicalPackage[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !packages.length) return null;
  return <section id="goi-kham" aria-labelledby="packages-title" className={styles.section}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="packages-title" eyebrow={config?.eyebrow || "Gói khám"}
        title={config?.title || "Hiểu rõ gói khám trước khi chọn"} description={config?.description || "Cùng một trật tự thông tin để dễ đối chiếu hạng mục và chi phí."}
        href="/goi-kham" linkLabel="Tất cả gói khám" />
      {loading ? <Skeleton /> : <ul className={styles.packageGrid}>{packages.map(item => <li key={item.id}><PackageTile item={item} /></li>)}</ul>}
    </div>
  </section>;
}
