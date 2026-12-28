"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, CalendarClock, ClipboardList, MailCheck, Stethoscope } from "lucide-react";

const STEPS = [
  { title: "Chọn dịch vụ", text: "Bác sĩ hoặc gói khám", icon: Stethoscope },
  { title: "Chọn giờ", text: "Thấy trước chi phí", icon: CalendarClock },
  { title: "Điền thông tin", text: "Không cần tài khoản", icon: ClipboardList },
  { title: "Xác nhận", text: "Nhập mã gửi về email", icon: MailCheck },
] as const;

/** Mục quy trình ở trang chủ. Cuộn tới mới chạy và luôn từ bước 1, ra khỏi màn hình hoặc ẩn tab thì dừng; nhịp chạy nằm ở CSS (flow-*). */
export function HomeProcess({ title = "Đặt lịch trong 4 bước" }: { title?: string }) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof IntersectionObserver === "undefined") return;
    let inView = false;
    const update = () => setRunning(inView && !document.hidden);
    // Thấy nửa hàng thì bắt đầu, khuất hẳn mới dừng, để cuộn nhích qua lại không làm chạy lại từ đầu. Trừ phần thanh đầu trang che
    // và một phần năm phía dưới: trên màn hình cao, hàng này ló sẵn ở mép dưới khi người xem còn ở ảnh lớn.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= 0.5) inView = true;
      else if (!entry.isIntersecting) inView = false;
      update();
    }, { threshold: [0, 0.5], rootMargin: "-80px 0px -20%" });
    observer.observe(list);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // Chỉ gắn tên hiệu ứng khi đang chạy: gắn sẵn từ đầu thì trình duyệt tính giờ từ lúc mở trang, màu và vạch sẽ lệch với cú bùng của mốc.
  const play = (animationName: string) => (running ? { animationName } : undefined);
  return (
    <section id="quy-trinh" aria-labelledby="process-title" className="bg-[var(--public-canvas)]">
      <div className="ui-container py-7 text-center sm:py-10">
        <h2 id="process-title" className="text-xl font-semibold sm:text-[1.5625rem]">{title}</h2>
        <span aria-hidden="true" className="mx-auto mt-2.5 block h-[3px] w-[34px] rounded bg-[var(--dk-teal,var(--public-primary))]" />
        <ol ref={listRef} data-run={running} className="flow mx-auto mt-6 grid w-fit text-left md:mt-8 md:w-full md:max-w-5xl md:grid-cols-4 md:text-center">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1;
            const Icon = step.icon;
            return (
              <li key={step.title} style={{ "--flow-step": index } as CSSProperties} className={`relative flex items-center gap-4 md:flex-col md:gap-3 ${last ? "" : "pb-7 md:pb-0"}`}>
                <span aria-hidden="true" className="flow-node h-12 w-12 md:h-14 md:w-14">
                  <Icon className="h-6 w-6" strokeWidth={1.75} />
                  <i className="flow-now" style={play(`flow-fill-${index + 1}`)}><Icon className="h-6 w-6" strokeWidth={1.75} /></i>
                </span>
                {last ? null : <span aria-hidden="true" className="flow-line"><i style={play(`flow-line-${index + 1}`)} /></span>}
                <div className="min-w-0">
                  <h3 data-text={step.title} className="flow-title text-base font-semibold text-[var(--public-ink)]">{step.title}</h3>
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
