"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * Khung mở theo thao tác bấm: mã tách riêng, tải trước bằng `preload`, và hiện ngay trong lượt vẽ đầu nếu mã đã có.
 * Không dùng next/dynamic cho loại này: React giữ nội dung vừa hết chờ thêm 0,3 giây mới cho hiện, nên lần mở đầu tiên luôn bị trễ.
 */
export function lazyOverlay<P extends object>(load: () => Promise<ComponentType<P>>) {
  let Loaded: ComponentType<P> | null = null;
  let pending: Promise<void> | null = null;
  const preload = () =>
    (pending ??= load().then(
      (component) => { Loaded = component; },
      // Rớt mạng lúc tải trước thì lần sau thử lại.
      () => { pending = null; },
    ));

  function Overlay(props: P) {
    const [Ready, setReady] = useState<ComponentType<P> | null>(() => Loaded);
    useEffect(() => {
      if (Ready) return;
      let active = true;
      void preload().then(() => { if (active) setReady(() => Loaded); });
      return () => { active = false; };
    }, [Ready]);
    return Ready ? <Ready {...props} /> : null;
  }

  return Object.assign(Overlay, { preload });
}
