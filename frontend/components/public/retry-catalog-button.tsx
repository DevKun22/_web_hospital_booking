"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export function RetryCatalogButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
    className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-[var(--public-border)] px-4 font-semibold text-[var(--public-primary)]">
    {pending ? "Đang tải lại..." : "Thử lại"}
  </button>;
}
