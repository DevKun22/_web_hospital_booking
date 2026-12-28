"use client";

import dynamic from "next/dynamic";
import { useCallback, useState, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { ANDROID_APK_NOTE, ANDROID_APK_URL, ANDROID_INSTALL_STEPS, ANDROID_STORE_NOTE, appPlatform, type AppPlatform } from "@/lib/android-app";

// Chân trang có ở mọi trang nên phần vẽ mã QR chỉ tải khi bấm.
const AppDownloadDialog = dynamic(() => import("@/components/public/app-download-dialog"), { ssr: false });

const subscribe = () => () => {};
const clientPlatform = (): AppPlatform => appPlatform(navigator.userAgent);
const serverPlatform = (): AppPlatform => "desktop";

/** Nút tải app: máy tính mở mã QR, điện thoại Android tải thẳng rồi hiện ba bước cài, thiết bị Apple không hiện. `compact` là bản nhỏ ở dải trên cùng. */
export function AppDownload({ compact = false }: { compact?: boolean }) {
  const platform = useSyncExternalStore(subscribe, clientPlatform, serverPlatform);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (platform === "ios") return null;
  const android = platform === "android";
  return (
    <div className={compact ? "shrink-0" : "mt-5"}>
      <a
        href={ANDROID_APK_URL}
        onClick={(event) => {
          if (!android) event.preventDefault();
          setOpen(true);
        }}
        className={`inline-flex items-center justify-center bg-white font-semibold text-[var(--public-solid)] transition hover:bg-white/90 ${compact ? "min-h-6 gap-1.5 rounded-full px-3 text-xs" : "min-h-11 w-full gap-2 rounded-lg px-4 text-sm sm:w-auto"}`}
      >
        <Smartphone className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />Tải app Android
      </a>
      {open && android && !compact ? (
        <div role="status" className="mt-3 text-sm text-white/80">
          <ol className="list-decimal space-y-1.5 pl-5">
            {ANDROID_INSTALL_STEPS.map((step) => <li key={step}>{step}</li>)}
          </ol>
          <p className="mt-2 text-xs">{ANDROID_APK_NOTE}. {ANDROID_STORE_NOTE}</p>
        </div>
      ) : null}
      {open && (!android || compact) ? <AppDownloadDialog onClose={close} /> : null}
    </div>
  );
}
