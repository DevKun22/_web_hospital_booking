import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { PatientPrescription } from "@/lib/patient-portal-types";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { prescriptionNeedsCode } from "@/lib/visit-code";

export const PRESCRIPTION_TONES: Record<PatientPrescription["stateTone"], { text: string; border: string }> = {
  TODO: { text: "text-[var(--public-warning)]", border: "border-[var(--public-warning)]" },
  DONE: { text: "text-[var(--public-success)]", border: "border-[var(--public-success)]" },
  NEUTRAL: { text: "text-[var(--public-text-soft)]", border: "border-[var(--public-border)]" },
  CANCELLED: { text: "text-[var(--public-danger)]", border: "border-[var(--public-danger)]" },
};

/** "Mỗi lần 1 viên, 2 lần/ngày, 2 ngày": ghép đúng chữ bác sĩ đã ghi. */
const usageOf = (item: PatientPrescription["items"][number]) => [`Mỗi lần ${item.dosage}`, item.frequency, item.duration].filter(Boolean).join(", ");

/** Một đơn thuốc trong danh sách theo lần khám và trong kết quả khám. */
export function PrescriptionRow({ prescription }: { prescription: PatientPrescription }) {
  const cancelled = prescription.state === "CANCELLED";
  return (
    <>
    <Link href={`/tai-khoan/ho-so-suc-khoe/don-thuoc/${prescription.id}`} className="flex items-start gap-3 px-4 py-3.5 hover:bg-[var(--public-surface-muted)]">
      <span className="min-w-0 flex-1">
        <span className={`block text-sm font-semibold ${PRESCRIPTION_TONES[prescription.stateTone].text}`}>{prescription.stateLabel}</span>
        {prescription.items.map((item) => (
          <span key={item.id} className="mt-1 block text-sm">
            <span className={`block font-semibold ${cancelled ? "text-[var(--public-muted)] line-through" : ""}`}>{item.medicineName}{item.quantity ? ` · ${item.quantity} ${item.unit || ""}` : ""}</span>
            {cancelled ? null : <span className="block text-[var(--public-text-soft)]">{usageOf(item)}</span>}
          </span>
        ))}
        <span className="mt-1 block text-xs text-[var(--public-muted)]">{[prescription.stateNote, prescription.prescriptionCode].filter(Boolean).join(" · ")}</span>
      </span>
      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
    </Link>
    {prescriptionNeedsCode(prescription.state) ? <div className="px-4 pb-3.5 pt-2"><VisitCodeButton visit={prescription.appointment} counter="pharmacy" /></div> : null}
    </>
  );
}
