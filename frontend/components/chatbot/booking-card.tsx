import { ArrowRight } from "lucide-react";
import { formatChatbotDate } from "@/lib/chatbot-ui";
import { formatCurrency } from "@/lib/format";
import type { ChatbotDraftSummary } from "@/lib/types";

// Tóm tắt lựa chọn và chuyển sang đặt lịch để kiểm tra khung giờ mới nhất.
export function BookingCard({ summary, onContinue }: { summary?: ChatbotDraftSummary; onContinue: () => void }) {
  if (!summary?.doctor || !summary.slot) return null;
  const { doctor, slot } = summary;

  return (
    <section className="kun-rise mx-3 mb-2 rounded-xl border border-[var(--public-primary)] bg-white p-2.5" aria-label="Giờ khám đã chọn">
      <p className="truncate text-sm font-semibold text-[var(--public-ink)]">
        {doctor.name} · {slot.startTime}, {formatChatbotDate(slot.date)}
      </p>
      <p className="text-xs text-[var(--public-text-soft)]">Chưa giữ chỗ</p>
      <p className="truncate text-xs text-[var(--public-text-soft)]">
        {summary.package ? `${summary.package.name} · ${formatCurrency(summary.package.price)}` : `${doctor.departmentName} · Phí khám ${formatCurrency(doctor.fee)}`}
      </p>
      <button
        type="button"
        onClick={onContinue}
        className="public-button-primary mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white"
      >
        Tiếp tục đặt lịch
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
