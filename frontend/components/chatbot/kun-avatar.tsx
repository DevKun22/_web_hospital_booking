import { cn } from "@/lib/utils";

// Kun: biểu tượng của trợ lý ảo, một tia sáng lớn kèm một tia nhỏ màu thương hiệu. Vẽ bằng SVG để sắc nét ở mọi cỡ và nhẹ;
// chuyển động (lấp lánh, xoay khi rê chuột hay đang nghĩ) nằm trong globals.css (.kun-*) và tắt khi người dùng chọn giảm chuyển động.

export type KunMood = "idle" | "thinking" | "alert";

export function KunAvatar({ mood = "idle", size = 40, className }: { mood?: KunMood; size?: number; className?: string }) {
  const alert = mood === "alert";
  return (
    <span className={cn("kun", `kun--${mood}`, className)} style={{ width: size, height: size }} role="img" aria-label="Kun, trợ lý ảo">
      <svg className="kun__star" viewBox="0 0 64 64" aria-hidden="true"><path
        d="M28 10c2.6 15.6 9.4 22.4 25 25-15.600 2.6-22.400 9.4-25 25-2.600-15.600-9.400-22.400-25-25 15.600-2.600 22.400-9.400 25-25Z"
        fill={alert ? "var(--public-danger)" : "var(--public-primary)"}
      /></svg>
      <svg className="kun__spark" viewBox="0 0 64 64" aria-hidden="true"><path d="M49 3c1.2 7 4.3 10.100 11.300 11.300-7 1.2-10.100 4.300-11.300 11.300-1.200-7-4.300-10.100-11.300-11.300 7-1.200 10.100-4.300 11.300-11.300Z" fill={alert ? "var(--public-danger)" : "var(--dk-teal)"} /></svg>
    </span>
  );
}
