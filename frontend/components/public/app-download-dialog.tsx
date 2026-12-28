"use client";

import { QRCodeSVG } from "qrcode.react";
import { SmallDialog } from "@/components/public/small-dialog";
import { ANDROID_APK_NOTE, ANDROID_APK_URL, ANDROID_STORE_NOTE } from "@/lib/android-app";

export default function AppDownloadDialog({ onClose }: { onClose: () => void }) {
  return (
    <SmallDialog title="Tải app Android" onClose={onClose}>
      <div className="mx-auto w-fit rounded-xl border border-[var(--public-border)] bg-white p-2">
        <QRCodeSVG value={ANDROID_APK_URL} size={208} level="M" marginSize={2} title="Mã QR tải app Android" />
      </div>
      <p className="mt-3 font-semibold">Dùng camera điện thoại Android quét mã</p>
      <p className="mt-1 text-sm text-[var(--public-muted)]">{ANDROID_APK_NOTE}</p>
      <p className="mt-3 text-xs text-[var(--public-muted)]">{ANDROID_STORE_NOTE}</p>
      <a href={ANDROID_APK_URL} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--public-primary)] underline-offset-4 hover:underline">Tải tệp về máy này</a>
    </SmallDialog>
  );
}
