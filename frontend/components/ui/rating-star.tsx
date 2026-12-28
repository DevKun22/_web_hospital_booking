import { Star } from "lucide-react";

/** Sao đánh giá: một màu vàng ở mọi nơi (--rating-star, cùng mã với AppPalette.star của app). Con số đi kèm mới là nội dung cho trình đọc màn hình. */
export function RatingStar({ on = true, className = "mr-1 inline h-3.5 w-3.5 -translate-y-px" }: { on?: boolean; className?: string }) {
  return <Star className={`${className} ${on ? "fill-[var(--rating-star)] text-[var(--rating-star)]" : "text-slate-300"}`} aria-hidden="true" />;
}
