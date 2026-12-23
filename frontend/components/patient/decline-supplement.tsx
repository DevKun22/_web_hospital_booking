"use client";

import { useState } from "react";
import { useMutationToast } from "@/components/patient/patient-toast";
import { useDeclineSupplement } from "@/features/portal/hooks";
import { formatMoney } from "@/lib/format";

/** Người khám không lấy thuốc bổ sung chưa thu: hỏi xác nhận rồi gỡ khoản phải trả. */
export function DeclineSupplement({ invoiceId, supplementId, amount }: { invoiceId: string; supplementId: string; amount: number }) {
  const [asking, setAsking] = useState(false);
  const decline = useDeclineSupplement(invoiceId);
  useMutationToast(decline, { fallbackError: "Không bỏ được khoản này." });
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-[var(--public-border)] px-4 text-sm font-semibold">
        Tôi không lấy thuốc này
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-lg bg-[var(--public-surface-muted)] p-4 text-sm">
      <p className="font-semibold">Bạn sẽ tự mua thuốc bên ngoài và không trả {formatMoney(amount)} tại quầy?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={decline.isPending} onClick={() => decline.mutate(supplementId)} className="public-button-primary min-h-11 rounded-lg px-4 font-semibold disabled:opacity-60">
          {decline.isPending ? "Đang gửi..." : "Đúng, tôi không lấy"}
        </button>
        <button type="button" onClick={() => setAsking(false)} className="min-h-11 rounded-lg px-4 font-semibold">Giữ lại</button>
      </div>
    </div>
  );
}
