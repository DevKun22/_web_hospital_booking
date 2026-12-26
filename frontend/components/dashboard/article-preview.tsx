"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArticleView, type ArticleViewData } from "@/components/public/article-view";

export type PreviewDevice = "desktop" | "phone";
const WIDTH: Record<PreviewDevice, number> = { desktop: 1280, phone: 390 };

/**
 * Bài đang soạn, hiện đúng như trang công khai. Dựng trong một khung riêng có bề rộng của thiết bị, vì bố cục trang đổi theo
 * bề rộng màn hình; khung máy tính được thu nhỏ cho vừa hộp. Không lưu và không gửi gì lên máy chủ.
 */
export function ArticlePreview({ article, device }: { article: ArticleViewData; device: PreviewDevice }) {
  const area = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [body, setBody] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!area.current) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(area.current);
    return () => observer.disconnect();
  }, []);

  // Hộp hẹp như trên điện thoại thì chỉ xem cỡ điện thoại, thu nhỏ bản máy tính sẽ không đọc được.
  const width = size.width < 640 ? Math.min(WIDTH.phone, size.width || WIDTH.phone) : WIDTH[device];
  const scale = Math.min(1, (size.width || width) / width);

  const prepare = (frame: HTMLIFrameElement) => {
    const page = frame.contentDocument;
    if (!page) return;
    for (const style of document.querySelectorAll('link[rel="stylesheet"], style')) page.head.append(style.cloneNode(true));
    setBody(page.body);
  };

  return (
    <div ref={area} className="ds-article-preview">
      <iframe
        title="Bản xem trước bài viết"
        srcDoc='<!doctype html><html lang="vi"><head></head><body></body></html>'
        onLoad={(event) => prepare(event.currentTarget)}
        style={{ width, height: size.height / scale, transform: `scale(${scale})`, marginLeft: Math.max(0, (size.width - width * scale) / 2) }}
      />
      {body
        ? createPortal(
            // Chỉ để xem: bấm liên kết hay nút trong bài không rời khỏi hộp soạn.
            <div
              className="public-site min-h-screen bg-[var(--public-canvas)] text-[var(--public-ink)]"
              onClickCapture={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <ArticleView article={article} />
            </div>,
            body,
          )
        : null}
    </div>
  );
}
