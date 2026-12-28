import { Clock3, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { AppDownload } from "@/components/public/app-download";
import { BrandLogo } from "@/components/branding/brand-logo";
import { FooterLookupLink } from "@/components/public/footer-lookup-link";
import { FooterFacilities } from "@/components/public/footer-facilities";
import { BRAND_NAME, PROJECT_NOTICE } from "@/lib/brand";
import type { SiteSettingsValue } from "@/lib/types";

const normalizeExternalUrl = (value: string) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);

const socialLabel = (key: string) => {
  const labels: Record<string, string> = {
    facebook: "Facebook",
    youtube: "YouTube",
    zalo: "Zalo",
    linkedin: "LinkedIn",
    tiktok: "TikTok",
  };
  return labels[key.toLowerCase()] || key;
};

/** Số cấp cứu y tế toàn quốc. */
const EMERGENCY_NUMBER = "115";

const linkClass = "block py-1 text-white/80 transition hover:text-white hover:underline hover:underline-offset-4";

// Điện thoại: hai nút lớn dễ bấm, số và địa chỉ email vẫn đọc được ngay bên dưới.
const contactButton = "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-white/15 px-3 text-sm font-semibold text-white";

// Hai nhóm liên kết dịch vụ; điều khoản và chính sách nằm ở thanh dưới cùng. Không lặp lại nút đặt lịch, ô tìm kiếm hay trang nội bộ vì đầu trang đã có.
const LINK_GROUPS = [
  {
    title: "Dịch vụ",
    links: [
      { href: "/chuyen-khoa", label: "Chuyên khoa" },
      { href: "/bac-si", label: "Bác sĩ" },
      { href: "/goi-kham", label: "Gói khám" },
      { href: "/kien-thuc", label: "Kiến thức" },
    ],
  },
  {
    title: "Hỗ trợ",
    links: [
      { href: "/ho-tro", label: "Liên hệ" },
      { href: "/huong-dan/dat-lich", label: "Hướng dẫn đặt lịch" },
      { href: "/tai-khoan/lich-hen", label: "Tra cứu lịch hẹn", lookup: true },
      { href: "/hoi-dap", label: "Câu hỏi thường gặp" },
    ],
  },
] as const;

const LEGAL_LINKS = [
  { href: "/dieu-khoan", label: "Điều khoản" },
  { href: "/chinh-sach-bao-mat", label: "Bảo mật" },
] as const;

// Footer công khai gọn: liên hệ và mạng xã hội, hai nhóm liên kết, địa điểm khám, thanh dưới cùng (bản quyền, điều khoản, số cấp cứu).
// Liên hệ chỉ hiện khi cơ sở đã cấu hình; không dùng số điện thoại giả để lấp chỗ trống.
export function PublicSiteFooter({ settings }: { settings: SiteSettingsValue | null }) {
  const hospitalName = settings?.hospitalName?.trim() || BRAND_NAME;
  const hotline = settings?.hotline?.trim() || settings?.emergencyHotline?.trim() || "";
  const socialLinks = Object.entries(settings?.socialLinks || {}).filter(([, value]) => Boolean(value?.trim()));

  return (
    <footer className="bg-[linear-gradient(180deg,var(--footer-from)_0%,var(--footer-to)_100%)] text-white">
      <div className="ui-container grid grid-cols-2 gap-x-6 gap-y-7 py-8 sm:py-10 lg:grid-cols-[1.4fr_0.8fr_0.9fr_1.4fr] lg:gap-10">
        <div className="col-span-2 lg:col-span-1">
          <BrandLogo variant="light" size="md" />
          {hotline || settings?.email ? (
            <div className="mt-4 flex gap-2 sm:hidden">
              {hotline ? <a href={`tel:${hotline}`} className={contactButton}><Phone className="h-4 w-4" aria-hidden="true" />Gọi điện</a> : null}
              {settings?.email ? <a href={`mailto:${settings.email}`} className={contactButton}><Mail className="h-4 w-4" aria-hidden="true" />Gửi email</a> : null}
            </div>
          ) : null}
          <ul className="mt-4 space-y-2 text-sm text-white/80">
            {hotline ? (
              <li>
                <a href={`tel:${hotline}`} className="inline-flex items-center gap-2.5 transition hover:text-white">
                  <Phone className="h-4 w-4 shrink-0 text-[var(--footer-accent)]" aria-hidden="true" />
                  <span className="tabular-nums">{hotline}</span>
                </a>
              </li>
            ) : null}
            {settings?.email ? (
              <li>
                <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2.5 transition hover:text-white">
                  <Mail className="h-4 w-4 shrink-0 text-[var(--footer-accent)]" aria-hidden="true" />
                  <span className="break-all">{settings.email}</span>
                </a>
              </li>
            ) : null}
            {settings?.workingHours ? (
              <li className="flex items-start gap-2.5">
                <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--footer-accent)]" aria-hidden="true" />
                <span>{settings.workingHours.split("·").map((part) => <span key={part} className="block">{part.trim()}</span>)}</span>
              </li>
            ) : null}
          </ul>
          {socialLinks.length ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Mạng xã hội">
              {socialLinks.map(([key, value]) => (
                <li key={key}>
                  <a
                    href={normalizeExternalUrl(value)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-9 items-center rounded-full border border-white/40 px-3.5 text-xs font-medium text-white transition hover:bg-white/15"
                  >
                    {socialLabel(key)}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          <AppDownload />
        </div>

        {LINK_GROUPS.map((group) => (
          <nav key={group.title} aria-label={group.title}>
            <p className="text-sm font-semibold text-white">{group.title}</p>
            <ul className="mt-3 text-sm">
              {group.links.map((link) => (
                <li key={link.href}>
                  {"lookup" in link ? <FooterLookupLink className={linkClass} /> : <Link prefetch={false} href={link.href} className={linkClass}>{link.label}</Link>}
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <FooterFacilities fallbackAddress={settings?.address} fallbackMapUrl={settings?.mapUrl} />
      </div>

      <div className="border-t border-white/15 bg-black/20">
        <div className="ui-container flex flex-col gap-2 py-4 text-xs leading-5 text-white/80 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {hospitalName}
            {LEGAL_LINKS.map((link) => (
              <span key={link.href}> · <Link prefetch={false} href={link.href} className="underline-offset-4 hover:text-white hover:underline">{link.label}</Link></span>
            ))}
          </p>
          <p>
            <strong className="font-semibold text-white">{PROJECT_NOTICE}</strong>
          </p>
          <a href={`tel:${EMERGENCY_NUMBER}`} className="inline-flex min-h-11 items-center gap-2 self-start rounded-lg border border-white/50 px-3.5 text-sm font-semibold text-white transition hover:bg-white/15 sm:self-auto">
            <Phone className="h-4 w-4" aria-hidden="true" />Cấp cứu: {EMERGENCY_NUMBER}
          </a>
        </div>
      </div>
    </footer>
  );
}
