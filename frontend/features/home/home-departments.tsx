"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Sparkles } from "lucide-react";
import { openPublicChatbot } from "@/lib/public-ui-events";
import type { PublicHomeData } from "@/components/public/public-home-types";
import { HomeSectionHeading, Skeleton } from "./home-parts";
import type { HomePageSectionConfig } from "@/lib/types";
import styles from "./home-sections.module.css";

type Department = PublicHomeData["departments"][number];

// Cả thẻ là một liên kết: tên khoa và các dấu hiệu hay gặp để người khám tự nhận ra khoa cần tới.
function DepartmentTile({ department }: { department: Department }) {
  const signs = (department.symptomKeywords || []).filter(Boolean).slice(0, 3).join(", ") || department.triageDescription || department.description || "";
  return <Link prefetch={false} href={department.slug ? `/chuyen-khoa/${department.slug}` : `/bac-si?departmentId=${department.id}`} className={`${styles.card} ${styles.department}`}>
    <h3>{department.name}</h3>
    <p className={styles.muted}>{signs.charAt(0).toUpperCase() + signs.slice(1)}</p>
  </Link>;
}

export function DepartmentsSection({ departments, config, loading }: { departments: Department[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !departments.length) return null;
  const kunSpan = { "--kun-desktop": 4 - departments.length % 4, "--kun-mobile": 2 - departments.length % 2 } as CSSProperties;
  return <section id="chuyen-khoa" aria-labelledby="departments-title" className={styles.section}>
    <div className={`ui-container ${styles.sectionInner}`}>
      <HomeSectionHeading id="departments-title" title={config?.title || "Chuyên khoa"}
        description={config?.description || "Tìm hiểu chuyên khoa phù hợp trước khi chọn bác sĩ và lịch khám."} href="/chuyen-khoa" linkLabel="Tất cả chuyên khoa" />
      {loading ? <Skeleton count={4} /> : <ul className={styles.departmentGrid} data-reveal-group="rise">
        {departments.map(item => <li key={item.id}><DepartmentTile department={item} /></li>)}
        <li className={styles.kun} style={kunSpan}>
          <p>Chưa rõ nên khám khoa nào?</p>
          <button type="button" onClick={() => openPublicChatbot()} aria-label="Hỏi Kun để được gợi ý"><Sparkles size={16} aria-hidden="true" />Hỏi Kun</button>
        </li>
      </ul>}
    </div>
  </section>;
}
