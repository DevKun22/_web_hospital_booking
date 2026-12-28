"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { TopicMark } from "@/components/public/topic-mark";
import { SmartImage } from "@/components/ui/smart-image";
import { formatCurrency } from "@/lib/format";
import type { HomePageSectionConfig, MedicalPackage } from "@/lib/types";
import { HomeSectionHeading, Skeleton } from "./home-parts";
import styles from "./home-sections.module.css";

const SHOWN_ITEMS = 3;

// Bấm chỗ nào trong thẻ cũng mở gói; riêng nút hạng mục nằm trên lớp liên kết đó nên chỉ mở thêm mục tại chỗ.
function PackageTile({ item, highlight }: { item: MedicalPackage; highlight: boolean }) {
  const [open, setOpen] = useState(false);
  const names = (item.items || []).filter(entry => entry.included);
  const rest = names.length - SHOWN_ITEMS;
  return <article className={`${styles.card} ${styles.packageCard}`}>
    <div className={styles.packageHead}>
      <span className={styles.packageMark}>
        {item.image ? <SmartImage src={item.image} widths={[80, 160]} sizes="48px" alt="" width={48} height={48} /> : <TopicMark kind="package" topic={item.department?.name} />}
      </span>
      <div><h3><Link prefetch={false} href={`/goi-kham/${item.slug || item.id}`}>{item.name}</Link></h3><p className={styles.muted}>{[item.department?.name, item.isBHYTSupport ? "Có hỗ trợ BHYT" : ""].filter(Boolean).join(" · ")}</p></div>
      {highlight ? <p className={styles.popular}>Nổi bật</p> : null}
    </div>
    <p className={styles.packagePrice}>{formatCurrency(item.finalPrice)}</p>
    <p className={styles.muted}>Đã gồm khám bác sĩ và phí dịch vụ</p>
    {names.length ? <ul className={styles.packageItems} id={`goi-${item.id}`}>
      {(open ? names : names.slice(0, SHOWN_ITEMS)).map(entry => <li key={entry.id}><Check size={16} aria-hidden="true" />{entry.name}</li>)}
    </ul> : <p className={styles.packageItems}>{item.summary || item.description}</p>}
    {rest > 0 ? <button type="button" className={styles.moreItems} aria-expanded={open} aria-controls={`goi-${item.id}`} onClick={() => setOpen(value => !value)}>{open ? "Thu gọn" : `+${rest} hạng mục`}</button> : null}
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
