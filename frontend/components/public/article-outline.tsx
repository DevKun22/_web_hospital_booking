"use client";

import { useEffect, useState } from "react";

// Mục lục bài viết: mục đang đọc được tô đậm theo vị trí cuộn; không có JavaScript vẫn là danh sách liên kết thường.
export function ArticleOutline({ items, title = "Trong bài viết" }: { items: { id: string; text: string }[]; title?: string }) {
  const [active, setActive] = useState("");

  useEffect(() => {
    const headings = items.map((item) => document.getElementById(item.id)).filter((node): node is HTMLElement => Boolean(node));
    if (!headings.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const anchorOffset = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) || 0;
      let current = "";
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > anchorOffset + 2) break;
        current = heading.id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const article = headings[0].closest("article");
    const observer = article && typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (article) observer?.observe(article);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  return (
    <nav aria-label="Mục lục" className="rounded-2xl border border-[var(--public-border)] bg-[var(--public-surface)] p-4">
      <p className="text-base font-semibold">{title}</p>
      <ol className="mt-2 text-sm">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active === item.id ? "location" : undefined}
              className={`flex min-h-11 items-center py-1.5 ${active === item.id ? "font-semibold text-[var(--public-primary)]" : "text-[var(--public-text-soft)] hover:text-[var(--public-primary)]"}`}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
