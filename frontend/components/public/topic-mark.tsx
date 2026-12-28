import { Apple, Baby, Bone, BookOpen, ClipboardCheck, Droplets, Ear, Eye, Footprints, Hand, HeartPulse, Siren, Stethoscope, type LucideIcon } from "lucide-react";

type Tone = "primary" | "success" | "danger";

// Từ khóa trong tên khoa hoặc chủ đề bài viết, dòng trên được xét trước. App dùng cùng danh sách ở core/widgets/app_topic_mark.dart: đổi một nơi thì đổi cả hai.
const TOPICS: [string[], LucideIcon, Tone][] = [
  [["cấp cứu"], Siren, "danger"],
  [["dinh dưỡng"], Apple, "success"],
  [["lối sống"], Footprints, "success"],
  [["khám sức khỏe"], ClipboardCheck, "primary"],
  [["tim mạch"], HeartPulse, "primary"],
  [["cơ xương khớp"], Bone, "primary"],
  [["tai mũi họng"], Ear, "primary"],
  [["nội tiết"], Droplets, "primary"],
  [["da liễu"], Hand, "primary"],
  [["sản", "thai", "nhi"], Baby, "primary"],
  [["mắt"], Eye, "primary"],
];
const TONES: Record<Tone, string> = {
  primary: "bg-[var(--public-primary-soft)] text-[var(--public-primary)]",
  success: "bg-[var(--public-success-soft)] text-[var(--public-success)]",
  danger: "bg-[var(--public-danger-soft)] text-[var(--public-danger)]",
};

/** Ô thay ảnh của gói khám và bài viết khi quản trị chưa tải ảnh: biểu tượng theo khoa hoặc chủ đề, không dùng ảnh minh họa để khỏi bị hiểu là ảnh thật. */
export function TopicMark({ topic, kind, iconClassName = "h-6 w-6", className = "" }: { topic: string | null | undefined; kind: "package" | "article"; iconClassName?: string; className?: string }) {
  const words = ` ${(topic ?? "").toLocaleLowerCase("vi")} `;
  const [, Icon, tone] = TOPICS.find(([keys]) => keys.some((key) => words.includes(` ${key} `))) ?? [[], kind === "article" ? BookOpen : Stethoscope, "primary" as Tone];
  return <span aria-hidden="true" className={`flex h-full w-full items-center justify-center ${TONES[tone]} ${className}`}><Icon className={iconClassName} strokeWidth={1.75} /></span>;
}
