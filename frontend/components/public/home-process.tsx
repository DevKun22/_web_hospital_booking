"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarClock, ClipboardList, MailCheck, Stethoscope } from "lucide-react";
import { isModalOpen } from "@/lib/modal-freeze";

const STEPS = [
  { title: "Chọn dịch vụ", text: "Bác sĩ hoặc gói khám", icon: Stethoscope },
  { title: "Chọn giờ", text: "Thấy trước chi phí", icon: CalendarClock },
  { title: "Điền thông tin", text: "Không cần tài khoản", icon: ClipboardList },
  { title: "Xác nhận", text: "Nhập mã gửi về email", icon: MailCheck },
] as const;

// Một vòng: vạch chạy tới mốc nào thì mốc đó sáng và gợn sóng; đủ bốn mốc thì giữ yên, cả hàng mờ dần cùng lúc, nghỉ rồi chạy lại.
// "lit" là mốc cuối đang sáng, "filled" là số vạch đã đầy, "ms" là thời gian giữ.
type Frame = { lit: number; filled: number; ms: number; off?: boolean };
const REST: Frame = { lit: STEPS.length - 1, filled: STEPS.length - 1, ms: 3000 };
const FRAMES: Frame[] = [
  { ...REST, off: true, ms: 800 },
  { lit: -1, filled: 0, ms: 500 },
  { lit: 0, filled: 0, ms: 1200 },
  ...STEPS.slice(1).flatMap((_, index): Frame[] => [
    { lit: index, filled: index + 1, ms: 550 },
    { lit: index + 1, filled: index + 1, ms: index + 2 === STEPS.length ? REST.ms : 1200 },
  ]),
];

/** Mục quy trình ở trang chủ. Chỉ chạy khi đang trong màn hình; chưa chạy hoặc máy bật giảm chuyển động thì cả bốn bước sáng sẵn. */
export function HomeProcess({ title = "Đặt lịch trong 4 bước" }: { title?: string }) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list || window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof IntersectionObserver === "undefined") return;
    let timer = 0;
    let index = -1;
    const next = () => {
      if (document.hidden || isModalOpen()) {
        timer = window.setTimeout(next, 1000);
        return;
      }
      index = (index + 1) % FRAMES.length;
      setFrame(FRAMES[index]);
      timer = window.setTimeout(next, FRAMES[index].ms);
    };
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.isIntersecting) timer = window.setTimeout(next, 1200);
    }, { threshold: 0.4 });
    observer.observe(list);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  const { lit, filled, off = false } = frame ?? REST;
  return (
    <section id="quy-trinh" aria-labelledby="process-title" className="bg-[var(--public-canvas)]">
      <div className="ui-container py-7 text-center sm:py-10">
        <h2 id="process-title" className="text-xl font-semibold sm:text-[1.5625rem]">{title}</h2>
        <span aria-hidden="true" className="mx-auto mt-2.5 block h-[3px] w-[34px] rounded bg-[var(--dk-teal,var(--public-primary))]" />
        <ol ref={listRef} data-off={off} className="step-loop mx-auto mt-6 grid w-fit text-left md:mt-8 md:w-full md:max-w-5xl md:grid-cols-4 md:text-center">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1;
            const on = index <= lit && !off;
            const Icon = step.icon;
            return (
              <li key={step.title} className={`relative flex items-center gap-4 md:flex-col md:gap-3 ${last ? "" : "pb-7 md:pb-0"}`}>
                <span
                  aria-hidden="true"
                  data-on={on}
                  data-now={Boolean(frame) && on && index === lit}
                  className="step-node flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[var(--public-border)] bg-[var(--public-surface)] text-[var(--public-muted)] data-[on=true]:border-[var(--public-solid)] data-[on=true]:bg-[var(--public-solid)] data-[on=true]:text-white md:h-14 md:w-14"
                >
                  <Icon className="h-6 w-6" strokeWidth={1.75} />
                </span>
                {last ? null : (
                  <>
                    <span aria-hidden="true" data-done={index < filled} className="step-line step-line--down absolute bottom-1.5 left-[1.4375rem] top-[3.375rem] w-[3px] bg-[var(--public-border)] md:hidden"><i className="bg-[var(--public-solid)]" /></span>
                    <span aria-hidden="true" data-done={index < filled} className="step-line absolute left-[calc(50%+2.375rem)] top-[1.625rem] hidden h-[3px] w-[calc(100%-4.75rem)] bg-[var(--public-border)] md:block"><i className="bg-[var(--public-solid)]" /></span>
                  </>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[var(--public-ink)]">{step.title}</h3>
                  <p className="text-sm text-[var(--public-muted)]">{step.text}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <Link prefetch={false} href="/huong-dan/dat-lich" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--public-primary)] underline-offset-4 hover:underline md:mt-5">
          Xem hướng dẫn<ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
