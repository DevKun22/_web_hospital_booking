"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { renewPatientWebSession } from "@/lib/patient-portal-api";

export function OpenPatientFile({ path }: { path: string }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"opening" | "retry" | "signed-out">("opening");

  useEffect(() => {
    let active = true;
    void renewPatientWebSession().then((signedIn) => {
      if (!active) return;
      if (signedIn) window.location.replace(`${path}?da-lam-moi=1`);
      else setStatus("signed-out");
    }).catch(() => {
      if (active) setStatus("retry");
    });
    return () => { active = false; };
  }, [attempt, path]);

  return (
    <main className="public-site grid min-h-screen place-items-center bg-[var(--public-canvas)] p-4 text-[var(--public-ink)]">
      <div className="max-w-sm space-y-4 text-center">
        <p role="status">
          {status === "opening" ? "Đang mở tệp kết quả…" :
            status === "signed-out" ? "Phiên đã hết hạn. Đăng nhập để xem kết quả." :
            "Chưa mở được tệp kết quả. Kiểm tra kết nối rồi thử lại."}
        </p>
        {status === "retry" ? (
          <button type="button" className="public-button-primary px-4 py-2" onClick={() => {
            setStatus("opening");
            setAttempt((previous) => previous + 1);
          }}>Thử lại</button>
        ) : null}
        {status === "signed-out" ? (
          <Link href="/tai-khoan/dang-nhap?next=/tai-khoan/ho-so-suc-khoe" className="public-button-primary px-4 py-2">Đăng nhập</Link>
        ) : null}
      </div>
    </main>
  );
}
