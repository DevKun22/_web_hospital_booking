import { Square, Volume2 } from "lucide-react";
import { useReadAloud } from "@/components/chatbot/kun-voice";

/** Nút "Nghe" dưới câu trả lời của Kun: chỉ đọc phần chữ, không đọc các thẻ hóa đơn hay đơn thuốc. */
export function ListenButton({ id, text }: { id: string; text: string }) {
  const { available, active, toggle } = useReadAloud(id, text);
  if (!available) return null;
  const Icon = active ? Square : Volume2;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={active ? "Dừng đọc câu trả lời" : "Nghe câu trả lời"}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-[var(--public-primary)] hover:bg-[var(--public-primary-soft)]"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {active ? "Dừng" : "Nghe"}
    </button>
  );
}
