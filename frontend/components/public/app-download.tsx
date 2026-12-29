"use client";

import dynamic from "next/dynamic";
import { useCallback, useState, useSyncExternalStore } from "react";
import { Copy, ExternalLink, Smartphone } from "lucide-react";
import { SheetRow, sheetRowClass } from "@/components/public/bottom-nav-bar";
import { ANDROID_APK_NOTE, ANDROID_APK_SIZE, ANDROID_APK_URL, ANDROID_CHROME_URL, ANDROID_INSTALL_STEPS, ANDROID_STORE_NOTE, appPlatform, type AppPlatform } from "@/lib/android-app";

// Chân trang có ở mọi trang nên phần vẽ mã QR chỉ tải khi bấm.
const AppDownloadDialog = dynamic(() => import("@/components/public/app-download-dialog"), { ssr: false });

const subscribe = () => () => {};
const clientPlatform = (): AppPlatform => appPlatform(navigator.userAgent);
const serverPlatform = (): AppPlatform => "desktop";

/** Dòng tải app trong menu điện thoại; chỉ hiện trên Android vì thiết bị khác không cài được tệp APK. */
export function AppDownloadRow() {
  const platform = useSyncExternalStore(subscribe, clientPlatform, serverPlatform);
  const [started, setStarted] = useState(false);
  if (platform !== "android" && platform !== "android-in-app") return null;
  const inApp = platform === "android-in-app";
  const hint = inApp ? "Mở bằng Chrome để tải" : started ? "Tải xong, mở tệp để cài" : ANDROID_APK_SIZE;
  return (
    <a href={inApp ? ANDROID_CHROME_URL : ANDROID_APK_URL} onClick={() => setStarted(true)} className={sheetRowClass()}>
      <SheetRow icon={Smartphone} label="Tải app Android" hint={hint} />
    </a>
  );
}

/** Web đang mở trong Zalo, Facebook...: app đó không nhận tệp APK nên đưa người dùng sang Chrome, kèm cách tự mở. */
function InAppDownload() {
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ANDROID_APK_URL);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="mt-5">
      <a href={ANDROID_CHROME_URL} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-[var(--public-solid)] transition hover:bg-white/90">
        <ExternalLink className="h-4 w-4" aria-hidden="true" />Mở bằng Chrome để tải app
      </a>
      <button type="button" onClick={copy} className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white/15 px-4 !text-sm font-semibold text-white transition hover:bg-white/25">
        <Copy className="h-4 w-4" aria-hidden="true" />{copied ? "Đã sao chép" : "Sao chép liên kết"}
      </button>
      <p role="status" className="mt-3 text-sm text-white/80">
        {copied
          ? "Mở Chrome, dán liên kết vào ô địa chỉ là tải được."
          : copied === false
            ? <>Chưa sao chép được. Nhấn giữ để chép liên kết: <span className="select-all break-all">{ANDROID_APK_URL}</span></>
            : "Ứng dụng này không tải được tệp cài đặt. Không mở được Chrome? Bấm dấu ba chấm ở góc trên, chọn mở bằng trình duyệt."}
      </p>
    </div>
  );
}

/** Nút tải app: máy tính mở mã QR, điện thoại Android tải thẳng rồi hiện ba bước cài, thiết bị Apple không hiện. `compact` là bản nhỏ ở dải trên cùng. */
export function AppDownload({ compact = false }: { compact?: boolean }) {
  const platform = useSyncExternalStore(subscribe, clientPlatform, serverPlatform);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (platform === "ios") return null;
  if (platform === "android-in-app" && !compact) return <InAppDownload />;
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
