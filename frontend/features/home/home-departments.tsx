"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";
import { openPublicChatbot } from "@/lib/public-ui-events";
import type { PublicHomeData } from "@/components/public/public-home-types";
import { Skeleton } from "./home-parts";
import type { HomePageSectionConfig } from "@/lib/types";
import styles from "./home-sections.module.css";
import specialty from "./home-departments.module.css";

type Department = PublicHomeData["departments"][number] & { availableSlotCount?: number };

function DepartmentTile({ department }: { department: Department }) {
  const keywords = (department.symptomKeywords || []).filter(Boolean).slice(0, 3);
  return <Link prefetch={false}
    href={department.slug ? `/chuyen-khoa/${department.slug}` : `/bac-si?departmentId=${department.id}`}
    className={specialty.card}>
    <div className={specialty.cardHeading}><h3>{department.name}</h3><ArrowUpRight size={17} aria-hidden="true" /></div>
    <p>{keywords.length ? keywords.join(", ") : department.triageDescription || department.description}</p>
    {department.availableSlotCount ? <span className={specialty.availability}>Có giờ gợi ý</span> : null}
    <span className={specialty.cardFooter}>Xem chuyên khoa<ArrowRight size={14} aria-hidden="true" /></span>
  </Link>;
}

export function DepartmentsSection({ departments, config, loading }: { departments: Department[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !departments.length) return null;
  const kunSpan = { "--kun-desktop": 4 - departments.length % 4, "--kun-mobile": 2 - departments.length % 2 } as CSSProperties;
  return <section id="chuyen-khoa" aria-labelledby="departments-title" className={`${styles.section} ${specialty.section}`}>
    <div className={`ui-container ${specialty.inner}`}>
      <div className={specialty.heading}>
        <div><h2 id="departments-title">{config?.title || "Chuyên khoa"}</h2><span className={specialty.titleLine} aria-hidden="true" />
        <p className={styles.description}>{config?.description || "Tìm hiểu chuyên khoa phù hợp trước khi chọn bác sĩ và lịch khám."}</p>
        </div><Link prefetch={false} href="/chuyen-khoa" className={styles.textLink}>Xem tất cả<ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      {loading ? <Skeleton count={4} /> : <ul className={specialty.grid}>
        {departments.map(item => <li key={item.id}><DepartmentTile department={item} /></li>)}
        <li className={specialty.kun} style={kunSpan}>
          <div><p className={specialty.kunTitle}><Sparkles size={20} aria-hidden="true" />Chưa rõ nên khám khoa nào?</p><p className={specialty.kunDescription}>Trao đổi với Kun để được gợi ý trước khi chọn chuyên khoa.</p></div>
          <button type="button" onClick={() => openPublicChatbot()} aria-label="Hỏi Kun để được gợi ý">Hỏi Kun<ArrowRight size={15} aria-hidden="true" /></button>
        </li>
      </ul>}
    </div>
  </section>;
}
