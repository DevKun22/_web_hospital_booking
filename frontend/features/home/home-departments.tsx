import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { AskKunTile } from "@/components/public/ask-kun-tile";
import type { PublicHomeData } from "@/components/public/public-home-types";
import { HomeSpecialtyIcon, Skeleton } from "./home-parts";
import type { HomePageSectionConfig } from "@/lib/types";
import styles from "./home-sections.module.css";

type Department = PublicHomeData["departments"][number] & { availableSlotCount?: number };

function DepartmentTile({ department }: { department: Department }) {
  const keywords = (department.symptomKeywords || []).filter(Boolean).slice(0, 3);
  return <Link prefetch={false}
    href={department.slug ? `/chuyen-khoa/${department.slug}` : `/bac-si?departmentId=${department.id}`}
    className={styles.departmentCard}>
    <HomeSpecialtyIcon name={department.name} />
    <h3>{department.name}</h3>
    <p>{keywords.length ? keywords.join(", ") : department.triageDescription || department.description}</p>
    <ArrowUpRight className={styles.departmentArrow} size={16} aria-hidden="true" />
    {department.availableSlotCount ? <span className={styles.availability}>Có giờ gợi ý</span> : null}
  </Link>;
}

export function DepartmentsSection({ departments, config, loading }: { departments: Department[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !departments.length) return null;
  return <section id="chuyen-khoa" aria-labelledby="departments-title" className={styles.section}>
    <div className={`ui-container ${styles.sectionInner} ${styles.departmentLayout}`}>
      <div className={styles.departmentIntro}>
        <p className={styles.eyebrow}>{config?.eyebrow || "Chuyên khoa"}</p>
        <h2 id="departments-title">{config?.title || "Bắt đầu từ nhu cầu của bạn"}</h2>
        <p className={styles.description}>{config?.description || "Tìm hiểu chuyên khoa phù hợp trước khi chọn bác sĩ và lịch khám."}</p>
        <Link prefetch={false} href="/chuyen-khoa" className={styles.textLink}>Xem tất cả chuyên khoa<ArrowUpRight size={16} aria-hidden="true" /></Link>
        <div className={styles.kunCard}><Sparkles aria-hidden="true" /><AskKunTile /></div>
      </div>
      {loading ? <Skeleton count={6} /> : <ul className={`${styles.departmentGrid} ${departments.length === 1 ? styles.singleDepartment : departments.length === 2 ? styles.fewDepartments : ""}`}>
        {departments.map(item => <li key={item.id}><DepartmentTile department={item} /></li>)}
      </ul>}
    </div>
  </section>;
}
