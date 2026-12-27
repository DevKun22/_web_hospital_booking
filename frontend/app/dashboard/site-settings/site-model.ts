import type { DashboardBanner, HomePageConfigValue, SiteSettingsValue } from "@/lib/types";
import type { DsTone } from "@/components/ds";
import { formatVietnamDate, fromVietnamDateTimeInput, toVietnamDateTimeInput } from "@/lib/date";

// Cài đặt trang: kiểu biểu mẫu, giá trị mặc định và chuyển đổi dữ liệu tách khỏi trang.

export type TabKey = "home" | "settings" | "banners" | "faqs";

export type SiteForm = SiteSettingsValue & {
  logoAssetId: string;
  faviconAssetId: string;
  facebook: string;
  zalo: string;
  youtube: string;
  tiktok: string;
};

export type BannerForm = {
  title: string;
  subtitle: string;
  image: string;
  imageAssetId: string;
  linkUrl: string;
  /** Ngày dạng yyyy-mm-dd theo giờ Việt Nam; rỗng là không giới hạn. */
  startAt: string;
  endAt: string;
};

export const tabs: { id: TabKey; label: string }[] = [
  { id: "settings", label: "Thông tin trang" },
  { id: "home", label: "Bố cục trang chủ" },
  { id: "banners", label: "Banner" },
  { id: "faqs", label: "Câu hỏi thường gặp" },
];

export const emptyHomePageForm: HomePageConfigValue = {
  listPageSize: 8,
  announcement: {
    enabled: true,
    label: "Chương trình sức khỏe",
    message: "Chủ động chọn bác sĩ, ngày khám và gói chăm sóc phù hợp cho bạn và gia đình.",
    ctaLabel: "Xem chương trình",
    ctaHref: "/goi-kham",
    startAt: null,
    endAt: null,
  },
  sections: {
    serviceHub: { enabled: true },
    departments: { enabled: true, eyebrow: "Chuyên khoa", title: "Chuyên khoa", description: "Chọn theo dấu hiệu Quý khách đang gặp.", limit: 4 },
    doctors: { enabled: true, eyebrow: "Bác sĩ", title: "Bác sĩ đang nhận lịch", description: "Chọn một giờ để đặt ngay.", limit: 3 },
    packages: { enabled: true, eyebrow: "Gói khám", title: "Gói khám", description: "Chi phí và hạng mục hiển thị trước khi đặt.", limit: 3 },
    articles: { enabled: true, eyebrow: "Kiến thức", title: "Kiến thức sức khỏe", description: "Thông tin hữu ích để chủ động chăm sóc bản thân.", limit: 4 },
  },
};

export const configurableHomeSections: Array<{
  key: "departments" | "doctors" | "packages" | "articles";
  label: string;
}> = [
  { key: "departments", label: "Chuyên khoa" },
  { key: "doctors", label: "Bác sĩ" },
  { key: "packages", label: "Gói khám" },
  { key: "articles", label: "Bài viết" },
];

export const emptySiteForm: SiteForm = {
  hospitalName: "",
  logo: "",
  logoAssetId: "",
  favicon: "",
  faviconAssetId: "",
  hotline: "",
  emergencyHotline: "",
  email: "",
  address: "",
  workingHours: "",
  mapUrl: "",
  socialLinks: {},
  facebook: "",
  zalo: "",
  youtube: "",
  tiktok: "",
};

export const emptyBannerForm: BannerForm = { title: "", subtitle: "", image: "", imageAssetId: "", linkUrl: "", startAt: "", endAt: "" };

export const bannerStatusDisplay: Record<DashboardBanner["status"], { label: string; tone: DsTone }> = {
  LIVE: { label: "Đang hiện", tone: "good" },
  WAITING: { label: "Chờ chỗ trống", tone: "info" },
  SCHEDULED: { label: "Chưa tới ngày", tone: "warn" },
  EXPIRED: { label: "Hết hạn", tone: "neutral" },
  OFF: { label: "Đang tắt", tone: "neutral" },
};

/** Khoảng ngày hiện của banner, ví dụ "từ 05/01/2027 đến hết 29/04/2027". */
export const bannerPeriod = ({ startAt, endAt }: Pick<DashboardBanner, "startAt" | "endAt">) => {
  if (!startAt && !endAt) return "hiện mãi";
  return [startAt ? `từ ${formatVietnamDate(startAt)}` : "", endAt ? `đến hết ${formatVietnamDate(endAt)}` : ""].filter(Boolean).join(" ");
};

export const toNullable = (value: string) => value.trim() || null;

export const toSiteForm = (settings?: SiteSettingsValue): SiteForm => {
  const socialLinks = settings?.socialLinks || {};
  return {
    ...emptySiteForm,
    ...settings,
    hospitalName: settings?.hospitalName || "",
    logo: settings?.logo || "",
    logoAssetId: "",
    favicon: settings?.favicon || "",
    faviconAssetId: "",
    hotline: settings?.hotline || "",
    emergencyHotline: settings?.emergencyHotline || "",
    email: settings?.email || "",
    address: settings?.address || "",
    workingHours: settings?.workingHours || "",
    mapUrl: settings?.mapUrl || "",
    socialLinks,
    facebook: socialLinks.facebook || "",
    zalo: socialLinks.zalo || "",
    youtube: socialLinks.youtube || "",
    tiktok: socialLinks.tiktok || "",
  };
};

export const toBannerForm = (banner: DashboardBanner): BannerForm => ({
  title: banner.title,
  subtitle: banner.subtitle || "",
  image: banner.image,
  imageAssetId: "",
  linkUrl: banner.linkUrl || "",
  startAt: toVietnamDateTimeInput(banner.startAt).slice(0, 10),
  endAt: toVietnamDateTimeInput(banner.endAt).slice(0, 10),
});

/** Ngày bắt đầu tính từ 00:00, ngày kết thúc tính hết ngày đó, đều theo giờ Việt Nam. */
export const toBannerBody = (form: BannerForm) => ({
  title: form.title.trim(),
  subtitle: toNullable(form.subtitle),
  imageAssetId: form.imageAssetId || undefined,
  linkUrl: form.linkUrl || null,
  startAt: form.startAt ? fromVietnamDateTimeInput(`${form.startAt}T00:00`) : null,
  endAt: form.endAt ? fromVietnamDateTimeInput(`${form.endAt}T23:59`) : null,
});
