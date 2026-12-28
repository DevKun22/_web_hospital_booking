import Link from "next/link";
import { ArrowRight } from "lucide-react";

// Mục quy trình ở trang chủ: bốn bước đặt lịch, hiện dần một lần khi cuộn tới (home-motion). Điện thoại xếp dọc, mỗi bước một dòng.
const STEPS = [
  { title: "Chọn dịch vụ", text: "Bác sĩ hoặc gói khám" },
  { title: "Chọn giờ", text: "Thấy trước chi phí" },
  { title: "Điền thông tin", text: "Không cần tài khoản" },
  { title: "Xác nhận", text: "Nhập mã gửi về email" },
] as const;

export function HomeProcess({ title = "Đặt lịch trong 4 bước" }: { title?: string }) {
  return (
    <section id="quy-trinh" aria-labelledby="process-title" className="bg-[var(--public-canvas)]">
      <div className="ui-container py-7 sm:py-10">
        <div className="flex items-start justify-between gap-4" data-reveal="rise">
          <div>
            <h2 id="process-title" className="text-xl font-semibold min-[380px]:whitespace-nowrap sm:text-[1.5625rem]">{title}</h2>
            <span aria-hidden="true" className="mt-2.5 block h-[3px] w-[34px] rounded bg-[var(--dk-teal,var(--public-primary))]" />
          </div>
          <Link prefetch={false} href="/huong-dan/dat-lich" className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold text-[var(--public-primary)] underline-offset-4 hover:underline">
            Xem hướng dẫn<ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <ol className="mt-4 grid gap-3 sm:mt-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5" data-reveal-group="rise">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--public-solid)] text-sm font-semibold tabular-nums text-white sm:h-11 sm:w-11 sm:text-base">{index + 1}</span>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[var(--public-ink)]">{step.title}</h3>
                <p className="text-sm text-[var(--public-muted)]">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
