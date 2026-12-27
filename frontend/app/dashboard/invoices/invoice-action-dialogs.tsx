"use client";

import { useState } from "react";
import { DsButton, DsDialog, DsField, DsInput, DsKeyValue, DsNotice, DsSelect } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { useDashboardAppointment } from "@/lib/dashboard-appointments-query";
import { formatCurrency } from "@/lib/format";
import type { Invoice, PaymentMethod } from "@/lib/types";
import { InsuranceFields } from "./insurance-fields";
import {
  buildInsuranceForm,
  buildInsurancePayload,
  calculateInsuranceDiscount,
  defaultInsuranceFormFor,
  manualPayments,
  statusLabel,
  type InsuranceForm,
} from "./invoice-model";

// Các hộp thoại thao tác trên một hóa đơn: thu tại quầy, hủy, chỉnh giảm BHYT. Hoàn tiền ở refund-dialog.tsx. Mỗi hộp giữ trạng thái nhập riêng và chỉ gắn khi mở,
// nên luôn bắt đầu sạch. Gọi máy chủ xong thì báo cho trang qua onDone (trang cập nhật hóa đơn đang xem và làm mới danh sách).

type ActionProps = {
  invoice: Invoice;
  onClose: () => void;
  onDone: (updated: Invoice, message: string) => Promise<void>;
  onError: (message: string) => void;
};

/** Hóa đơn đổi trạng thái ở nơi khác trong lúc hộp đang mở: nói rõ và khóa nút, không để bấm rồi mới bị từ chối. */
function ChangedNotice({ invoice }: { invoice: Invoice }) {
  return (
    <DsNotice tone="warn">
      Hóa đơn vừa chuyển sang &quot;{statusLabel[invoice.status]}&quot; ở nơi khác. Đóng hộp này để xem trạng thái mới.
    </DsNotice>
  );
}

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export function PayInvoiceDialog({ invoice, onClose, onDone, onError }: ActionProps) {
  const [method, setMethod] = useState<Exclude<PaymentMethod, "VNPAY">>("CASH");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const changed = invoice.status !== "UNPAID" && !busy;

  const submit = async () => {
    if (["CARD", "BANK_TRANSFER"].includes(method) && reference.trim().length < 3) {
      onError("Vui lòng nhập mã tham chiếu của giao dịch");
      return;
    }
    setBusy(true);
    onError("");
    try {
      const updated = await apiRequest<Invoice>(`/dashboard/invoices/${invoice.id}/pay`, {
        method: "PATCH",
        body: { paymentMethod: method, paymentReference: reference.trim() || null },
      });
      await onDone(updated, "Đã thanh toán hóa đơn");
    } catch (err) {
      onError(errorText(err, "Không thanh toán được hóa đơn"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DsDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Ghi nhận thu tại quầy"
      description="Chỉ xác nhận sau khi nhân viên đã thực nhận tiền. VNPay được hệ thống tự ghi nhận qua cổng thanh toán."
      size="md"
      footer={
        <>
          <DsButton onClick={onClose}>Đóng</DsButton>
          <DsButton variant="primary" loading={busy} disabled={changed} onClick={() => void submit()}>
            Xác nhận đã thu
          </DsButton>
        </>
      }
    >
      {changed ? <ChangedNotice invoice={invoice} /> : null}
      {invoice.paymentTransactions.some((transaction) => transaction.status === "PENDING") ? (
        <DsNotice tone="warn">
          Có giao dịch trực tuyến đang chờ hoặc chưa đồng bộ hết hạn. Máy chủ sẽ kiểm tra lại và chặn thu tại quầy nếu giao dịch còn hiệu lực để tránh thu hai lần.
        </DsNotice>
      ) : null}
      <DsField label="Phương thức" htmlFor="pay-method">
        <DsSelect id="pay-method" value={method} onChange={(event) => setMethod(event.target.value as Exclude<PaymentMethod, "VNPAY">)}>
          {manualPayments.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </DsSelect>
      </DsField>
      {method !== "CASH" ? (
        <DsField label="Mã tham chiếu" htmlFor="pay-reference" required={method === "CARD" || method === "BANK_TRANSFER"}>
          <DsInput id="pay-reference" value={reference} maxLength={100} placeholder="Mã giao dịch trên POS hoặc ngân hàng" onChange={(event) => setReference(event.target.value)} />
        </DsField>
      ) : null}
      <DsKeyValue items={[{ label: "Số tiền cần thu", value: <strong>{formatCurrency(invoice.finalAmount)}</strong> }]} />
    </DsDialog>
  );
}

export function CancelInvoiceDialog({ invoice, onClose, onDone, onError }: ActionProps) {
  const [busy, setBusy] = useState(false);
  const changed = invoice.status !== "UNPAID" && !busy;

  const submit = async () => {
    setBusy(true);
    onError("");
    try {
      const updated = await apiRequest<Invoice>(`/dashboard/invoices/${invoice.id}/cancel`, { method: "PATCH" });
      await onDone(updated, "Đã hủy hóa đơn");
    } catch (err) {
      onError(errorText(err, "Không hủy được hóa đơn"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DsDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Xác nhận hủy hóa đơn"
      description="Hóa đơn chưa thanh toán sẽ chuyển sang trạng thái đã hủy; có thể chỉnh và mở lại sau."
      size="sm"
      footer={
        <>
          <DsButton onClick={onClose}>Giữ hóa đơn</DsButton>
          <DsButton variant="danger" loading={busy} disabled={changed} onClick={() => void submit()}>
            Xác nhận hủy
          </DsButton>
        </>
      }
    >
      {changed ? <ChangedNotice invoice={invoice} /> : null}
    </DsDialog>
  );
}

export function AdjustInvoiceDialog({ invoice, onClose, onDone, onError }: ActionProps) {
  const appointment = useDashboardAppointment(invoice.appointment.id).data;
  const verified = appointment?.insuranceStatus === "VERIFIED";
  const [editedForm, setForm] = useState<InsuranceForm | null>(null);
  // Hóa đơn chưa giảm trừ lần nào thì lấy mức hưởng ghi trong mã thẻ.
  const form = editedForm ?? (invoice.insuranceEligibleAmount ? buildInsuranceForm(invoice) : defaultInsuranceFormFor(appointment?.insuranceCoverageRate));
  const [busy, setBusy] = useState(false);
  // Thẻ không còn hiệu lực đối chiếu thì chỉ lưu được mức giảm bằng 0.
  const discount = verified ? calculateInsuranceDiscount(form) : 0;
  const changed = !["UNPAID", "CANCELLED"].includes(invoice.status) && !busy;
  const tooMuch = discount > invoice.totalAmount;
  const finalAmount = Math.max(invoice.totalAmount - discount, 0);

  const submit = async () => {
    if (tooMuch) {
      onError("Giảm trừ BHYT không được lớn hơn tổng tiền");
      return;
    }
    setBusy(true);
    onError("");
    try {
      const updated = await apiRequest<Invoice>(`/dashboard/invoices/${invoice.id}`, { method: "PATCH", body: verified ? buildInsurancePayload(form) : { insuranceEligibleAmount: 0, insuranceCoverageRate: 0, insuranceRouteType: null, insuranceNote: null } });
      await onDone(updated, invoice.status === "CANCELLED" ? "Đã điều chỉnh và mở lại hóa đơn" : "Đã điều chỉnh hóa đơn");
    } catch (err) {
      onError(errorText(err, "Không điều chỉnh được hóa đơn"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DsDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={invoice.status === "CANCELLED" ? "Chỉnh và mở lại hóa đơn" : "Chỉnh giảm BHYT"}
      description="Chỉ áp dụng cho hóa đơn chưa thanh toán. Nếu hóa đơn đang bị hủy, lưu điều chỉnh sẽ đưa hóa đơn về trạng thái chưa thanh toán."
      size="lg"
      footer={
        <>
          <DsButton onClick={onClose}>Đóng</DsButton>
          <DsButton variant="primary" disabled={busy || tooMuch || changed || !appointment} onClick={() => void submit()}>
            Lưu điều chỉnh
          </DsButton>
        </>
      }
    >
      {changed ? <ChangedNotice invoice={invoice} /> : null}
      <InsuranceFields idPrefix="adjust" appointment={appointment} form={form} onChange={setForm} />
      <DsKeyValue
        items={[
          { label: "Tổng tiền", value: formatCurrency(invoice.totalAmount) },
          { label: "Giảm BHYT mới", value: formatCurrency(discount) },
          { label: "Cần thu mới", value: <strong>{formatCurrency(finalAmount)}</strong> },
        ]}
      />
      {tooMuch ? <DsNotice tone="bad">Giảm trừ BHYT không được lớn hơn tổng tiền.</DsNotice> : null}
    </DsDialog>
  );
}
