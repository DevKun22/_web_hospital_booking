import { CalendarSearch, Check, ClipboardList, Stethoscope } from "lucide-react";
import { STEP_ORDER, stepIndex, type BookingStep } from "@/features/booking/model";

const LABELS: Record<BookingStep, string> = {
  service: "Dịch vụ",
  schedule: "Ngày và giờ",
  details: "Thông tin",
};

const ICONS = { service: Stethoscope, schedule: CalendarSearch, details: ClipboardList } as const;

// Thanh bước trên nền xanh của đầu trang: nút tròn nối nhau bằng đường kẻ, bước đã xong có dấu tích (bấm để quay lại), bước hiện tại có quầng sáng.
function BrandStepProgress({ step, onGo }: { step: BookingStep; onGo?: (step: BookingStep) => void }) {
  const active = stepIndex(step);
  return (
    <ol className="mt-4 grid grid-cols-3" aria-label="Các bước đặt lịch">
      {STEP_ORDER.map((key, index) => {
        const finished = index < active;
        const current = index === active;
        const Icon = ICONS[key];
        const canGo = Boolean(onGo) && finished;
        const node = (
          <span
            data-on={finished || current}
            data-now={current && index > 0}
            className={`step-node flex [--step-wave-delay:0.4s] [--step-wave:#fff] h-8 w-8 items-center justify-center rounded-full border-2 ${
              finished || current ? "border-white bg-white text-[var(--hero-from)]" : "border-white/60 text-white"
            } ${current ? "ring-4 ring-white/25" : ""}`}
            aria-hidden="true"
          >
            {finished ? <Check className="step-check h-4 w-4" /> : <Icon className="h-4 w-4" />}
          </span>
        );
        return (
          <li key={key} aria-current={current ? "step" : undefined} className="relative flex flex-col items-center text-center">
            {index < STEP_ORDER.length - 1 ? (
              <span aria-hidden="true" data-done={finished} className="step-line absolute left-[calc(50%+1.25rem)] top-[0.9rem] h-[3px] w-[calc(100%-2.5rem)] bg-white/30"><i className="bg-white" /></span>
            ) : null}
            {canGo ? (
              <button type="button" onClick={() => onGo?.(key)} aria-label={`Quay lại bước ${LABELS[key]}`} className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{node}</button>
            ) : (
              node
            )}
            <span className={`mt-1.5 hidden text-xs sm:block ${current ? "font-semibold text-white" : "text-white/80"}`}>{LABELS[key]}</span>
            <span className="sr-only">{`${LABELS[key]}${finished ? ", đã xong" : current ? ", đang làm" : ""}`}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function StepProgress({ step, compact = false, onGo }: { step: BookingStep; compact?: boolean; onGo?: (step: BookingStep) => void }) {
  if (!compact) return <BrandStepProgress step={step} onGo={onGo} />;
  const active = stepIndex(step);

  // Dải gọn dính dưới thanh menu khi phần đầu trang đã cuộn khuất: một dòng chữ và ba đoạn tiến trình.
  return (
    <div className="flex items-center gap-3">
      <p className="shrink-0 text-sm font-medium text-[var(--public-ink)]">
        Bước {active + 1}/{STEP_ORDER.length}<span className="hidden sm:inline">{` · ${LABELS[step]}`}</span>
      </p>
      <div className="grid flex-1 grid-cols-3 gap-1.5" aria-hidden="true">
        {STEP_ORDER.map((key, index) => (
          <span key={key} data-done={index <= active} className="step-line h-1 bg-[var(--public-border)]"><i className="bg-[var(--public-primary)]" /></span>
        ))}
      </div>
    </div>
  );
}
