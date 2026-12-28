"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DsButton, DsDialog, DsField, DsInput, DsNotice, DsSelect } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { formatVietnamDateTime } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import { liveQuery } from "@/lib/live-query";
import type { Invoice } from "@/lib/types";

// Một hộp thoại cho mọi kiểu hoàn tiền, theo đúng thứ tự nghiệp vụ: hoàn khoản nào, trả bằng cách nào, rồi mới ghi nhận.

type RefundableMedicine = {
  total: number;
  lines: Array<{ id: string; description: string; amount: number; source: "MAIN" | "SUPPLEMENT"; reason: "OUTSIDE" | "OUT_OF_STOCK" | "CANCELLED" }>;
};

type What = "MEDICINE" | "ALL";
type How = "NET" | "CASH" | "PORTAL" | "AUTO" | "RELEASE";

const lineReason = { OUTSIDE: "người khám tự mua", OUT_OF_STOCK: "kho hết hàng", CANCELLED: "đơn đã huỷ" } as const;
const fullReasons = ["Không được khám", "Thu nhầm", "Lý do khác"];

export function RefundChoice({ name, checked, disabled, title, note, amount, onSelect }: { name: string; checked: boolean; disabled?: boolean; title: string; note?: string; amount?: number; onSelect: () => void }) {
  return (
    <label style={{ display: "flex", gap: 10, alignItems: "flex-start", border: "1px solid var(--ds-line)", borderRadius: 8, padding: "10px 12px", opacity: disabled ? 0.65 : 1 }}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onSelect} style={{ marginTop: 3 }} />
      <span style={{ flex: 1 }}>
        {title}
        {note ? <small style={{ display: "block", color: "var(--ds-muted)" }}>{note}</small> : null}
      </span>
      {amount === undefined ? null : <strong style={{ flex: "none" }}>{formatCurrency(amount)}</strong>}
    </label>
  );
}

export function RefundDialog({
  invoice,
  canCollect,
  onClose,
  onDone,
  onError,
}: {
  invoice: Invoice;
  canCollect: boolean;
  onClose: () => void;
  onDone: (updated: Invoice, message: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const query = useQuery({
    queryKey: ["dashboard", "invoices", invoice.id, "medicine-refund"],
    queryFn: () => apiRequest<RefundableMedicine>(`/dashboard/invoices/${invoice.id}/medicine-refund`),
    ...liveQuery,
    gcTime: 0,
  });
  const [pickedWhat, setWhat] = useState<What | null>(null);
  const [pickedHow, setHow] = useState<How | null>(null);
  const [reasonType, setReasonType] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  // Nhớ đúng câu đã đánh dấu: số tiền đổi trong lúc hộp đang mở thì phải xác nhận lại.
  const [confirmedText, setConfirmedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const lines = query.data?.lines ?? [];
  const medicineTotal = query.data?.total ?? 0;
  const supplements = invoice.supplements ?? [];
  const unpaid = supplements.filter((item) => item.status === "UNPAID").reduce((sum, item) => sum + item.amount, 0);
  const paidSupplement = supplements
    .filter((item) => item.status === "PAID")
    .flatMap((item) => item.items)
    .reduce((sum, line) => sum + (line.refundedAt ? 0 : line.amount), 0);
  const alreadyReturned = invoice.items.reduce((sum, line) => sum + (line.refundedAt ? line.amount : 0), 0);
  const fullTotal = invoice.finalAmount - alreadyReturned + paidSupplement;

  // Đã gửi yêu cầu cho VNPay: chỉ còn ghi kết quả xem trên cổng, không mở thêm cách trả tiền nào để khỏi trả hai lần.
  const waiting = invoice.refundInProgress ?? null;
  const isVnpay = invoice.paymentMethod === "VNPAY";
  const canNet = canCollect && medicineTotal > 0 && unpaid >= medicineTotal;
  const canAuto = isVnpay && !invoice.refundedAmount;
  const what: What = waiting ? "ALL" : pickedWhat ?? (medicineTotal > 0 ? "MEDICINE" : "ALL");
  const allowed: How[] = waiting ? ["PORTAL", "RELEASE"] : what === "MEDICINE" ? [...(canNet ? (["NET"] as const) : []), "CASH", ...(isVnpay ? (["PORTAL"] as const) : [])] : ["CASH", ...(isVnpay ? (["PORTAL"] as const) : []), ...(canAuto ? (["AUTO"] as const) : [])];
  const how: How = pickedHow && allowed.includes(pickedHow) ? pickedHow : allowed[0];
  const locked = !waiting && what === "ALL" && unpaid > 0;

  const amount = what === "MEDICINE" ? medicineTotal : fullTotal;
  const collect = unpaid - medicineTotal;
  // Tiền đã thu qua VNPay thì phải có chứng từ hoàn, trừ khi bù trừ (không trả tiền ra) hoặc VNPay tự trả mã về.
  const needsReference = isVnpay && how !== "NET" && how !== "AUTO" && how !== "RELEASE" && (what === "ALL" || lines.some((line) => line.source === "MAIN"));

  const reset = () => {
    setConfirmedText("");
    setProblem("");
  };
  const chooseWhat = (value: What) => {
    setWhat(value);
    setHow(null);
    reset();
  };
  const chooseHow = (value: How) => {
    setHow(value);
    reset();
  };

  const confirmText =
    how === "RELEASE"
      ? "Cổng VNPay cho biết yêu cầu này không được hoàn."
      : how === "NET"
      ? collect > 0
        ? `Đã thu đủ ${formatCurrency(collect)} tiền chênh lệch từ người khám.`
        : "Đã giải thích với người khám: hai khoản bằng nhau, không thu thêm."
      : how === "AUTO"
        ? `Tôi hiểu yêu cầu chuyển ${formatCurrency(invoice.finalAmount)} gửi tới VNPay không hoàn tác được.`
        : `Đã trả ${formatCurrency(amount)} cho người khám.`;
  const confirmed = confirmedText === confirmText;
  const submitLabel =
    how === "RELEASE"
      ? "Gỡ yêu cầu hoàn"
      : how === "NET"
      ? collect > 0
        ? `Bù trừ và thu ${formatCurrency(collect)}`
        : "Bù trừ, không thu thêm"
      : how === "AUTO"
        ? `Chuyển ${formatCurrency(invoice.finalAmount)} qua VNPay`
        : `Ghi nhận đã hoàn ${formatCurrency(amount)}`;

  const validate = () => {
    if (how === "RELEASE") return confirmed ? "" : "Đánh dấu xác nhận trước khi gỡ.";
    if (what === "ALL" && !reasonType) return "Chọn lý do hoàn toàn bộ.";
    if (what === "ALL" && reasonType === "Lý do khác" && note.trim().length < 5) return "Nhập lý do, ít nhất 5 ký tự.";
    if (needsReference && reference.trim().length < 3) return "Nhập mã hoàn tiền (số phiếu chi, mã chuyển khoản hoặc mã hoàn VNPay).";
    if (needsReference && reference.trim() === invoice.paymentReference) return "Đây là mã giao dịch thanh toán, không phải mã hoàn tiền.";
    if (!confirmed) return "Đánh dấu xác nhận trước khi ghi.";
    return "";
  };

  const submit = async () => {
    const invalid = validate();
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    onError("");
    const base = `/dashboard/invoices/${invoice.id}`;
    const refundReason = [reasonType === "Lý do khác" ? "" : reasonType, note.trim()].filter(Boolean).join(": ");
    try {
      if (how === "RELEASE") {
        await onDone(await apiRequest<Invoice>(`${base}/refund/vnpay`, { method: "DELETE" }), "Đã gỡ yêu cầu hoàn. Có thể hoàn lại bằng cách khác.");
      } else if (what === "MEDICINE") {
        if (how === "NET") {
          await apiRequest(`${base}/medicine-refund/offset`, { method: "POST", body: { expectedCollect: collect } });
        } else {
          await apiRequest(`${base}/medicine-refund`, { method: "POST", body: { refundReference: reference.trim() || null, note: note.trim() || null } });
        }
        await onDone(await apiRequest<Invoice>(base), how === "NET" ? "Đã bù trừ tiền thuốc" : "Đã ghi nhận hoàn tiền thuốc");
      } else if (how === "AUTO") {
        const updated = await apiRequest<Invoice>(`${base}/refund/vnpay`, { method: "POST", body: { refundReason } });
        await onDone(updated, updated.status === "REFUNDED" ? "VNPay đã hoàn tiền" : "VNPay đang xử lý. Khi cổng VNPay báo hoàn xong, mở lại Hoàn tiền và chọn Đã hoàn trên cổng VNPay để ghi nhận.");
      } else {
        await onDone(await apiRequest<Invoice>(`${base}/refund`, { method: "PATCH", body: { refundReason, refundReference: reference.trim() || null } }), "Đã ghi nhận hoàn toàn bộ");
      }
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Không hoàn tiền được");
    } finally {
      setBusy(false);
    }
  };

  const heading = { margin: "4px 0 0", fontSize: 14 };

  return (
    <DsDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Hoàn tiền"
      description={`${invoice.invoiceCode} · đã thu hóa đơn chính ${formatCurrency(invoice.finalAmount)}`}
      size="md"
      footer={
        <>
          <DsButton onClick={onClose}>Đóng</DsButton>
          <DsButton variant={how === "AUTO" ? "danger" : "primary"} loading={busy} disabled={query.isLoading || locked || invoice.status !== "PAID"} onClick={() => void submit()}>
            {submitLabel}
          </DsButton>
        </>
      }
    >
      {query.isLoading ? <p>Đang tải các khoản cần hoàn...</p> : null}
      {query.isError ? <DsNotice tone="bad">Không tải được các khoản cần hoàn. Đóng hộp thoại rồi mở lại.</DsNotice> : null}
      {query.data ? (
        <div style={{ display: "grid", gap: 8 }}>
          {waiting ? (
            <DsNotice tone="warn">
              Đã gửi yêu cầu hoàn {formatCurrency(waiting.amount)} tới VNPay{waiting.requestedAt ? ` lúc ${formatVietnamDateTime(waiting.requestedAt)}` : ""}. Xem kết quả trên cổng VNPay rồi ghi lại ở đây.
            </DsNotice>
          ) : (
          <>
          <h4 style={heading}>1. Hoàn khoản nào?</h4>
          <RefundChoice
            name="refund-what"
            checked={what === "MEDICINE"}
            disabled={medicineTotal <= 0}
            title="Thuốc không được cấp"
            note={medicineTotal > 0 ? `${lines.map((line) => `${line.description} (${lineReason[line.reason]})`).join("; ")}. Phí khám giữ nguyên.` : "Không có thuốc nào chờ hoàn."}
            amount={medicineTotal > 0 ? medicineTotal : undefined}
            onSelect={() => chooseWhat("MEDICINE")}
          />
          <RefundChoice
            name="refund-what"
            checked={what === "ALL"}
            disabled={unpaid > 0}
            title="Toàn bộ hóa đơn"
            note={unpaid > 0 ? `Chưa chọn được: còn ${formatCurrency(unpaid)} tiền thuốc chưa thu.` : "Chỉ khi lần thu này không còn giá trị. Hoàn cả phí khám."}
            amount={fullTotal}
            onSelect={() => chooseWhat("ALL")}
          />
          </>
          )}

          {locked ? null : (
            <>
              {what === "ALL" && how !== "RELEASE" ? (
                <DsField label="Lý do hoàn toàn bộ" htmlFor="refund-reason-type" required>
                  <DsSelect id="refund-reason-type" value={reasonType} onChange={(event) => { setReasonType(event.target.value); setProblem(""); }}>
                    <option value="">Chọn lý do</option>
                    {fullReasons.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </DsSelect>
                </DsField>
              ) : null}

              <h4 style={heading}>{waiting ? "Cổng VNPay báo gì?" : `2. Trả lại ${formatCurrency(amount)} bằng cách nào?`}</h4>
              {allowed.includes("NET") ? (
                <RefundChoice name="refund-how" checked={how === "NET"} title="Bù trừ tại quầy" note={`Người khám đang nợ ${formatCurrency(unpaid)}, chỉ cần đưa thêm ${formatCurrency(collect)} tiền mặt.`} onSelect={() => chooseHow("NET")} />
              ) : null}
              {allowed.includes("CASH") ? <RefundChoice name="refund-how" checked={how === "CASH"} title="Tiền mặt hoặc chuyển khoản" onSelect={() => chooseHow("CASH")} /> : null}
              {allowed.includes("PORTAL") ? (
                <RefundChoice name="refund-how" checked={how === "PORTAL"} title={waiting ? "Đã hoàn xong" : "Đã hoàn trên cổng VNPay"} note={waiting ? "Nhập mã hoàn trên cổng để ghi sổ và báo người khám." : "Làm trên cổng VNPay trước, rồi nhập mã hoàn."} onSelect={() => chooseHow("PORTAL")} />
              ) : null}
              {allowed.includes("RELEASE") ? (
                <RefundChoice name="refund-how" checked={how === "RELEASE"} title="Không hoàn được" note="Gỡ yêu cầu này để hoàn lại bằng cách khác." onSelect={() => chooseHow("RELEASE")} />
              ) : null}
              {allowed.includes("AUTO") ? (
                <RefundChoice name="refund-how" checked={how === "AUTO"} title="Hoàn tự động qua VNPay" note={paidSupplement > 0 ? `VNPay chỉ trả ${formatCurrency(invoice.finalAmount)}. Trả thêm ${formatCurrency(paidSupplement)} tiền thuốc bổ sung tại quầy.` : "Hệ thống gửi yêu cầu hoàn tới VNPay."} onSelect={() => chooseHow("AUTO")} />
              ) : null}

              {how !== "NET" && how !== "AUTO" && how !== "RELEASE" ? (
                <DsField label="Mã hoàn tiền" htmlFor="refund-reference" required={needsReference} hint="Số phiếu chi, mã chuyển khoản hoặc mã hoàn VNPay">
                  <DsInput id="refund-reference" value={reference} maxLength={100} onChange={(event) => { setReference(event.target.value); setProblem(""); }} />
                </DsField>
              ) : null}
              {how !== "NET" && how !== "RELEASE" ? (
                <DsField label={what === "ALL" && reasonType === "Lý do khác" ? "Lý do" : "Ghi chú (không bắt buộc)"} htmlFor="refund-note" required={what === "ALL" && reasonType === "Lý do khác"}>
                  <DsInput id="refund-note" value={note} maxLength={300} onChange={(event) => { setNote(event.target.value); setProblem(""); }} />
                </DsField>
              ) : null}

              <h4 style={heading}>{waiting ? "Xác nhận" : "3. Xác nhận"}</h4>
              <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <input type="checkbox" checked={confirmed} onChange={(event) => { setConfirmedText(event.target.checked ? confirmText : ""); setProblem(""); }} style={{ marginTop: 3 }} />
                <span>{confirmText}</span>
              </label>
              {how !== "AUTO" ? <small style={{ color: "var(--ds-muted)" }}>Hệ thống chỉ ghi sổ, không tự chuyển tiền.</small> : null}
            </>
          )}
          {problem ? <DsNotice tone="bad">{problem}</DsNotice> : null}
        </div>
      ) : null}
    </DsDialog>
  );
}
