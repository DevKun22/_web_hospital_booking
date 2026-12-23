import { Bell, CalendarDays, ChevronRight, FileText, Pill, ReceiptText } from "lucide-react";
import Link from "next/link";
import type { ChatbotResultItem } from "@/lib/types";

export type RecordItem = Extract<ChatbotResultItem, { type: "record" }>;

export const RECORD_PAGES: Record<RecordItem["kind"], { list: string; detail?: string }> = {
  appointment: { list: "/tai-khoan/lich-hen", detail: "/tai-khoan/lich-hen" },
  invoice: { list: "/tai-khoan/hoa-don", detail: "/tai-khoan/hoa-don" },
  prescription: { list: "/tai-khoan/ho-so-suc-khoe", detail: "/tai-khoan/ho-so-suc-khoe/don-thuoc" },
  medical_record: { list: "/tai-khoan/ho-so-suc-khoe", detail: "/tai-khoan/ho-so-suc-khoe/ket-qua" },
  notification: { list: "/tai-khoan/thong-bao" },
};

const ICONS = { appointment: CalendarDays, invoice: ReceiptText, prescription: Pill, medical_record: FileText, notification: Bell };

const TONES = {
  TODO: { border: "border-[var(--public-warning)]", text: "text-[var(--public-warning)]" },
  UPCOMING: { border: "border-[var(--public-info)]", text: "text-[var(--public-info)]" },
  DONE: { border: "border-[var(--public-success)]", text: "text-[var(--public-success)]" },
  CANCELLED: { border: "border-[var(--public-danger)]", text: "text-[var(--public-danger)]" },
};

/** Một mục trong tài khoản. Trạng thái thể hiện bằng viền, biểu tượng và nhãn chữ, không tô nền; cả thẻ mở trang chi tiết. */
export function RecordCard({ item }: { item: RecordItem }) {
  const page = RECORD_PAGES[item.kind];
  const Icon = ICONS[item.kind];
  const tone = item.tone ? TONES[item.tone] : undefined;
  return (
    <Link
      href={page.detail ? `${page.detail}/${encodeURIComponent(item.id)}` : page.list}
      className={`flex min-h-11 items-center gap-2.5 rounded-xl bg-[var(--public-surface)] p-3 transition hover:bg-[var(--public-primary-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--public-primary)] ${tone ? `border-[1.5px] ${tone.border}` : "border border-[var(--public-border)]"}`}
    >
      <Icon className={`h-5 w-5 shrink-0 ${tone?.text ?? "text-[var(--public-primary)]"}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="text-sm font-semibold text-[var(--public-ink)]">{item.title}</span>
          {item.statusLabel ? <span className={`text-xs font-semibold ${tone?.text ?? "text-[var(--public-muted)]"}`}>{item.statusLabel}</span> : null}
        </span>
        <span className="block text-xs leading-5 text-[var(--public-muted)]">{item.subtitle}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
    </Link>
  );
}
