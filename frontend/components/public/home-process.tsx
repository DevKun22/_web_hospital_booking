"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { isModalOpen } from "@/lib/modal-freeze";

// Mục quy trình ở trang chủ: bốn bước đặt lịch, vạch chạy lần lượt qua từng bước rồi lặp lại (cùng kiểu dáng với thanh bước đặt lịch).
// Chỉ chạy khi mục đang nằm trong màn hình; chưa chạy hoặc máy bật giảm chuyển động thì cả bốn bước sáng sẵn.
const STEP_MS = 1300;
const HOLD_TICKS = 2;
const STEPS = [
  { title: "Chọn dịch vụ", text: "Bác sĩ hoặc gói khám" },
  { title: "Chọn giờ", text: "Thấy trước chi phí" },
  { title: "Điền thông tin", text: "Không cần tài khoản" },
  { title: "Xác nhận", text: "Nhập mã gửi về email" },
] as const;

export function HomeProcess({ title = "Đặt lịch trong 4 bước" }: { title?: string }) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const [tick, setTick] = useState(STEPS.length - 1);

  useEffect(() => {
    const list = listRef.current;
    if (!list || window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof IntersectionObserver === "undefined") return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer);
      if (!entry.isIntersecting) return;
      timer = window.setInterval(() => {
        if (!document.hidden && !isModalOpen()) setTick((current) => (current + 1) % (STEPS.length + HOLD_TICKS));
      }, STEP_MS);
    }, { threshold: 0.4 });
    observer.observe(list);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
    };
  }, []);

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
        <ol ref={listRef} className="mt-4 grid sm:mt-6 lg:grid-cols-4" data-reveal-group="rise">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1;
            return (
              <li key={step.title} className={`relative flex items-start gap-3 lg:flex-col ${last ? "" : "pb-5 lg:pb-0"}`}>
                <span aria-hidden="true" data-on={index <= tick} className="step-node flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[var(--public-border)] bg-[var(--public-surface)] text-sm font-semibold tabular-nums text-[var(--public-muted)] data-[on=true]:border-[var(--public-solid)] data-[on=true]:bg-[var(--public-solid)] data-[on=true]:text-white lg:h-11 lg:w-11 lg:text-base">{index + 1}</span>
                {last ? null : (
                  <>
                    <span aria-hidden="true" data-done={index < tick} className="step-line step-line--down absolute bottom-1 left-[1.0625rem] top-10 w-[3px] bg-[var(--public-border)] lg:hidden"><i className="bg-[var(--public-solid)]" /></span>
                    <span aria-hidden="true" data-done={index < tick} className="step-line absolute left-14 right-3 top-5 hidden h-[3px] bg-[var(--public-border)] lg:block"><i className="bg-[var(--public-solid)]" /></span>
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
      </div>
    </section>
  );
}
