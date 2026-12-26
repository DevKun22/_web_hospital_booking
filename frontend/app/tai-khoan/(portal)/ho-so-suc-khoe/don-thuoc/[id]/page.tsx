"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PRESCRIPTION_TONES } from "@/components/patient/prescription-row";
import { RelatedLinks } from "@/components/patient/related-links";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { usePrescription } from "@/features/portal/hooks";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { prescriptionNeedsCode } from "@/lib/visit-code";
import { formatMoney, formatShortDate } from "@/lib/format";
import type { PatientPrescription } from "@/lib/patient-portal-types";

const CARD = "rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] p-5";

type Medicine = PatientPrescription["items"][number];

// Tình trạng cấp thuốc: đã cấp, tự mua, hết thuốc; chưa xử lý thì không hiện gì.
function Fulfillment({ medicine }: { medicine: Medicine }) {
  if (medicine.fulfillmentStatus === "DISPENSED") return <span className="mt-1.5 inline-flex rounded-full bg-[var(--public-success-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--public-success)]">Đã cấp tại cơ sở khám</span>;
  if (medicine.fulfillmentStatus === "OUTSIDE") return <span className="mt-1.5 inline-flex rounded-full bg-[var(--public-surface-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--public-text-soft)]">Bạn tự mua tại nhà thuốc</span>;
  if (medicine.fulfillmentStatus === "OUT_OF_STOCK") {
    return <p className="mt-2 rounded-lg bg-[var(--public-warning-soft)] p-2.5 text-xs font-semibold text-[var(--public-warning)]">Cơ sở khám hết thuốc này. Mua tại nhà thuốc bên ngoài theo đơn.{medicine.fulfillmentNote ? ` ${medicine.fulfillmentNote}` : ""}</p>;
  }
  return null;
}

export default function PrescriptionDetailPage() {
  const id = String(useParams<{ id: string }>().id || "");
  const query = usePrescription(id);
  if (query.isLoading) return <PatientPageLoading label="Đang tải đơn thuốc..." />;
  if (query.isError || !query.data) return <PatientPageError message={query.error instanceof Error ? query.error.message : "Không tìm thấy đơn thuốc."} onRetry={() => query.refetch()} />;

  const item = query.data;
  const doctor = `${item.doctor.title ? `${item.doctor.title} ` : ""}${item.doctor.user.fullName}`;
  const department = item.doctor.department?.name;
  const meta = [item.appointment.patientName ? `Kê cho ${item.appointment.patientName}` : null, doctor, department, formatShortDate(item.issuedAt || item.createdAt)].filter(Boolean).join(" · ");
  const cancelled = item.state === "CANCELLED";
  const tone = PRESCRIPTION_TONES[item.stateTone];
  const { invoiceId } = item.related ?? {};
  // Việc phải làm với chính đơn này lấy từ cùng danh sách việc của lần khám.
  const todo = item.related?.todos.find((entry) => entry.target.id === item.id);
  const refund = item.billing.refundPending;

  return (
    <div className="space-y-5">
      <Link href="/tai-khoan/ho-so-suc-khoe?tab=prescriptions" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--public-text-soft)] hover:text-[var(--public-primary)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Quay lại đơn thuốc
      </Link>

      <header>
        <h1 className="text-2xl font-bold">Đơn thuốc {item.prescriptionCode}</h1>
        <p className="mt-1 text-sm text-[var(--public-muted)]">{meta}</p>
      </header>

      <section className={`rounded-xl border-2 bg-[var(--public-surface)] p-5 ${tone.border}`} aria-label="Tình trạng đơn thuốc">
        <h2 className={`text-lg font-bold ${tone.text}`}>{item.stateLabel}</h2>
        {cancelled ? <p className="mt-1 text-sm font-semibold">Không dùng thuốc trong đơn này.{item.cancelledAt ? ` Hủy ngày ${formatShortDate(item.cancelledAt)}.` : ""}</p> : null}
        {item.stateNote ? <p className="mt-1 text-sm">{item.stateNote}</p> : null}
        {todo && todo.hint !== item.stateNote ? <p className="mt-1 text-sm">{todo.hint}</p> : null}
        {refund ? <p className="mt-1 text-sm">Đến quầy thu ngân và đọc mã hóa đơn để nhận lại {formatMoney(refund)}.</p> : null}
        {invoiceId && (refund || item.state === "UNPAID") ? (
          <Link href={`/tai-khoan/hoa-don/${invoiceId}`} className="public-button-secondary mt-3 inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold">Mở hóa đơn</Link>
        ) : null}
        {prescriptionNeedsCode(item.state) ? <VisitCodeButton visit={item.appointment} counter="pharmacy" className="mt-3" /> : null}
      </section>

      <section className={CARD}>
        <h2 className="text-base font-bold">{cancelled ? "Thuốc trong đơn đã hủy" : "Thuốc và cách dùng"}</h2>
        <ul className="mt-3 space-y-3">
          {item.items.map((medicine) => (
            <li key={medicine.id} className="rounded-lg border border-[var(--public-border)] p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className={`font-semibold ${cancelled ? "text-[var(--public-muted)] line-through" : ""}`}>{medicine.medicineName}</h3>
                {medicine.quantity ? <span className="shrink-0 text-xs font-semibold text-[var(--public-muted)]">{medicine.quantity} {medicine.unit || ""}</span> : null}
              </div>
              {cancelled ? null : (
                <>
                  {item.items.length > 1 || medicine.fulfillmentNote ? <Fulfillment medicine={medicine} /> : null}
                  <dl className="mt-3 space-y-1.5 text-sm">
                    {[["Mỗi lần", medicine.dosage], ["Mỗi ngày", medicine.frequency], ["Trong", medicine.duration], ["Cách dùng", medicine.instruction]].filter(([, value]) => value).map(([label, value]) => (
                      <div key={label} className="flex gap-3">
                        <dt className="w-24 shrink-0 text-[var(--public-muted)]">{label}</dt>
                        <dd className="font-semibold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </li>
          ))}
        </ul>
        {item.note && !cancelled ? (
          <div className="mt-4 rounded-lg bg-[var(--public-primary-soft)] p-4 text-sm leading-6 text-[var(--public-primary-dark)]">
            <strong className="block">Lưu ý của bác sĩ</strong>
            {item.note}
          </div>
        ) : null}
        {cancelled ? null : <p className="mt-4 text-sm text-[var(--public-muted)]">Dùng đúng liều bác sĩ ghi. Có dấu hiệu bất thường thì liên hệ cơ sở khám.</p>}
      </section>
      <RelatedLinks related={item.related} current="prescription" />
    </div>
  );
}
