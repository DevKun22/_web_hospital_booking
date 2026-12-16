import { ArrowRight, CalendarSearch, ClipboardList, Stethoscope } from "lucide-react";
import Link from "next/link";

const STEPS = [
  { title: "Chọn dịch vụ", text: "Tìm chuyên khoa, bác sĩ hoặc gói khám phù hợp.", icon: Stethoscope },
  { title: "Chọn ngày và giờ", text: "Kiểm tra nơi khám và chi phí dự kiến theo giờ đã chọn.", icon: CalendarSearch },
  { title: "Nhập thông tin", text: "Xem lại thông tin, xác thực nếu được yêu cầu và nhận lịch hẹn.", icon: ClipboardList },
] as const;

export function HomeProcess({ title = "Đặt lịch trong 3 bước" }: { title?: string }) {
  return (
    <section id="quy-trinh" aria-labelledby="process-title" className="bg-[var(--public-canvas)]">
      <div className="ui-container py-9 sm:py-14">
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
          <div><p className="text-sm font-semibold text-[var(--public-primary)]">Trước buổi khám</p><h2 id="process-title" className="mt-2 text-2xl font-semibold sm:text-3xl">{title}</h2><p className="mt-3 text-base leading-7 text-[var(--public-muted)]">Có thể đặt lịch với tài khoản hoặc bằng email dành cho khách vãng lai.</p><Link prefetch={false} href="/huong-dan/dat-lich" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--public-primary)]">Xem hướng dẫn chi tiết<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map(({ title: stepTitle, text, icon: Icon }, index) => <li key={stepTitle} className="rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5"><div className="flex items-center justify-between"><Icon className="h-6 w-6 text-[var(--public-primary)]" aria-hidden="true" /><span className="text-sm font-semibold tabular-nums text-[var(--public-muted)]">0{index + 1}</span></div><h3 className="mt-5 text-base font-semibold">{stepTitle}</h3><p className="mt-2 text-sm leading-6 text-[var(--public-text-soft)]">{text}</p></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}
