import Link from "next/link";
import { AskKunTile } from "@/components/public/ask-kun-tile";
import type { PublicHomeData } from "@/components/public/public-home-types";
import { Band, SectionTitle, Skeleton } from "@/features/home/home-parts";
import type { HomePageSectionConfig } from "@/lib/types";

type Department = PublicHomeData["departments"][number] & { availableSlotCount?: number };

// Chuyên khoa ở trang chủ: lưới ô gọn xem hết trong một lần nhìn; ô cuối mời hỏi Kun và lấp phần trống của hàng cuối.
const SPAN_NARROW = ["col-span-2", "col-span-1"];
const SPAN_WIDE = ["sm:col-span-4", "sm:col-span-3", "sm:col-span-2", "sm:col-span-1"];

function DepartmentTile({ department }: { department: Department }) {
  const keywords = (department.symptomKeywords || []).filter(Boolean).slice(0, 3);
  return (
    <Link
      href={department.slug ? `/chuyen-khoa/${department.slug}` : `/bac-si?departmentId=${department.id}`}
      className="group flex h-full flex-col rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-3 transition hover:-translate-y-0.5 hover:border-[var(--public-primary)] motion-reduce:transform-none motion-reduce:transition-none sm:p-4"
    >
      <h3 className="text-base font-semibold text-[var(--public-ink)] group-hover:text-[var(--public-primary)]">{department.name}</h3>
      <p className="mt-1 line-clamp-2 text-sm text-[var(--public-muted)]">{keywords.length ? keywords.join(", ") : department.description}</p>
      {department.availableSlotCount ? (
        <p className="mt-auto flex items-center gap-1.5 pt-2 text-sm font-medium text-[var(--public-success)]">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--public-success)]" aria-hidden="true" />
          Còn giờ trống
        </p>
      ) : null}
    </Link>
  );
}

export function DepartmentsSection({ departments, config, loading }: { departments: Department[]; config?: HomePageSectionConfig; loading: boolean }) {
  if (!loading && !departments.length) return null;
  const count = departments.length;
  return (
    <Band id="chuyen-khoa" labelledBy="departments-title">
      <SectionTitle id="departments-title" title={config?.title || "Chuyên khoa"} description={config?.description || "Chọn theo dấu hiệu Quý khách đang gặp."} href="/chuyen-khoa" linkLabel="Xem tất cả" />
      <div className="mt-4 sm:mt-6">
        {loading ? (
          <Skeleton count={4} />
        ) : (
          <ul data-reveal-group="rise" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {departments.map((item) => <li key={item.id}><DepartmentTile department={item} /></li>)}
            <li className={`${SPAN_NARROW[count % 2]} ${SPAN_WIDE[count % 4]}`}><AskKunTile /></li>
          </ul>
        )}
      </div>
    </Band>
  );
}
