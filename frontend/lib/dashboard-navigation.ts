import {
  Bell,
  BellRing,
  Bot,
  BookOpenText,
  Building2,
  MapPin,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Images,
  LayoutDashboard,
  Palette,
  Package,
  Pill,
  Receipt,
  Settings,
  Scale,
  ScrollText,
  ShieldCheck,
  Star,
  Stethoscope,
  UserCog,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { can } from "@/lib/permissions";
import type { DashboardRole, DashboardUser } from "@/lib/types";

export type DashboardNavGroupKey =
  | "overview"
  | "operations"
  | "clinical"
  | "pharmacy"
  | "finance"
  | "catalog"
  | "engagement"
  | "system";

export type DashboardNavItem = {
  key: string;
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  // Hiện khi vai trò có BẤT KỲ quyền nào trong danh sách; rỗng = mọi nhân sự.
  permissions: readonly string[];
  group: DashboardNavGroupKey;
  // Truy cập được bằng đường dẫn nhưng không hiện trong sidebar và tìm nhanh.
  unlisted?: boolean;
};

export const dashboardNavGroups: ReadonlyArray<{
  key: DashboardNavGroupKey;
  label: string;
}> = [
  { key: "overview", label: "Tổng quan" },
  { key: "operations", label: "Vận hành khám" },
  { key: "clinical", label: "Lâm sàng" },
  { key: "pharmacy", label: "Dược" },
  { key: "finance", label: "Tài chính" },
  { key: "catalog", label: "Danh mục" },
  { key: "engagement", label: "Tương tác" },
  { key: "system", label: "Hệ thống" },
];

export const dashboardNavItems: readonly DashboardNavItem[] = [
  {
    key: "overview",
    href: "/dashboard",
    label: "Tổng quan",
    description: "Tình hình vận hành trong ngày",
    icon: LayoutDashboard,
    permissions: [],
    group: "overview",
  },
  {
    key: "appointments",
    href: "/dashboard/appointments",
    label: "Lịch hẹn",
    description: "Tiếp nhận và theo dõi lịch khám",
    icon: CalendarCheck,
    permissions: ["appointment.view"],
    group: "operations",
  },
  {
    key: "schedules",
    href: "/dashboard/schedules",
    label: "Lịch bác sĩ",
    description: "Ca làm việc và khung giờ khám",
    icon: CalendarClock,
    permissions: ["schedule.view"],
    group: "operations",
  },
  {
    key: "medical-records",
    href: "/dashboard/medical-records",
    label: "Hồ sơ khám",
    description: "Thông tin khám và kết quả điều trị",
    icon: FileText,
    permissions: ["record.view"],
    group: "clinical",
  },
  {
    key: "prescriptions",
    href: "/dashboard/prescriptions",
    label: "Đơn thuốc",
    description: "Quản lý chỉ định thuốc",
    icon: Pill,
    permissions: ["prescription.view"],
    group: "clinical",
  },
  {
    key: "pharmacy-queue",
    href: "/dashboard/pharmacy",
    label: "Cấp thuốc",
    description: "Đơn chờ cấp theo kho",
    icon: ClipboardList,
    permissions: ["pharmacy.view"],
    group: "pharmacy",
  },
  {
    key: "medicines",
    href: "/dashboard/medicines",
    label: "Kho thuốc",
    description: "Danh mục, tồn kho và lịch sử nhập xuất",
    icon: Warehouse,
    permissions: ["pharmacy.view"],
    group: "pharmacy",
  },
  {
    key: "invoices",
    href: "/dashboard/invoices",
    label: "Hóa đơn",
    description: "Thanh toán và đối soát",
    icon: Receipt,
    permissions: ["invoice.view"],
    group: "finance",
  },
  {
    key: "departments",
    href: "/dashboard/departments",
    label: "Chuyên khoa",
    description: "Danh mục chuyên khoa",
    icon: Building2,
    permissions: ["catalog.manage"],
    group: "catalog",
  },
  {
    key: "facilities",
    href: "/dashboard/facilities",
    label: "Cơ sở khám",
    description: "Địa điểm khám và cơ sở mặc định",
    icon: MapPin,
    permissions: ["catalog.manage"],
    group: "catalog",
  },
  {
    key: "my-profile",
    href: "/dashboard/my-profile",
    label: "Hồ sơ giới thiệu",
    description: "Phần giới thiệu công khai của bạn",
    icon: UserCog,
    permissions: ["profile.request"],
    group: "catalog",
  },
  {
    key: "profile-reviews",
    href: "/dashboard/profile-reviews",
    label: "Duyệt hồ sơ bác sĩ",
    description: "Bản giới thiệu bác sĩ gửi chờ duyệt",
    icon: ClipboardCheck,
    permissions: ["profile.review"],
    group: "catalog",
  },
  {
    key: "doctors",
    href: "/dashboard/doctors",
    label: "Bác sĩ",
    description: "Hồ sơ và phân công bác sĩ",
    icon: Stethoscope,
    permissions: ["catalog.manage"],
    group: "catalog",
  },
  {
    key: "packages",
    href: "/dashboard/packages",
    label: "Gói khám",
    description: "Danh mục dịch vụ và giá",
    icon: Package,
    permissions: ["catalog.manage"],
    group: "catalog",
  },
  {
    key: "inbox",
    href: "/dashboard/inbox",
    label: "Thông báo của tôi",
    description: "Việc cần chú ý dành riêng cho bạn",
    icon: Bell,
    permissions: [],
    group: "overview",
  },
  {
    key: "notifications",
    href: "/dashboard/notifications",
    label: "Thông báo ứng dụng",
    description: "Chiến dịch và lịch sử gửi",
    icon: BellRing,
    permissions: ["notification.broadcast"],
    group: "engagement",
  },
  {
    key: "reviews",
    href: "/dashboard/reviews",
    label: "Đánh giá",
    description: "Phản hồi về bác sĩ và dịch vụ",
    icon: Star,
    permissions: ["review.view"],
    group: "engagement",
  },
  {
    key: "chatbot",
    href: "/dashboard/chatbot",
    label: "Trợ lý tư vấn",
    description: "Cấu hình trợ lý và nội dung tư vấn",
    icon: Bot,
    permissions: ["chatbot.view"],
    group: "engagement",
  },
  {
    key: "users",
    href: "/dashboard/users",
    label: "Nhân sự",
    description: "Tài khoản và phân quyền",
    icon: Users,
    permissions: ["user.manage"],
    group: "system",
  },
  {
    key: "site-settings",
    href: "/dashboard/site-settings",
    label: "Cài đặt trang",
    description: "Nhận diện và nội dung công khai",
    icon: Settings,
    permissions: ["settings.view"],
    group: "system",
  },
  {
    key: "articles",
    href: "/dashboard/articles",
    label: "Kiến thức sức khỏe",
    description: "Bài viết và nguồn tri thức chatbot",
    icon: BookOpenText,
    permissions: ["article.write"],
    group: "engagement",
  },
  {
    key: "uploads",
    href: "/dashboard/uploads",
    label: "Thư viện ảnh",
    description: "Quản lý tài nguyên truyền thông",
    icon: Images,
    permissions: ["content.manage"],
    group: "system",
  },
  {
    key: "system-configuration",
    href: "/dashboard/system-configuration",
    label: "Cấu hình hệ thống",
    description: "Tham số đặt lịch, xác thực và truy cập",
    icon: Settings,
    permissions: ["settings.view", "chatbot.view"],
    group: "system",
  },
  {
    key: "permissions",
    href: "/dashboard/permissions",
    label: "Phân quyền",
    description: "Quyền của từng vai trò",
    icon: ShieldCheck,
    permissions: ["rbac.manage"],
    group: "system",
  },
  {
    key: "legal",
    href: "/dashboard/legal",
    label: "Điều khoản",
    description: "Điều khoản và chính sách bảo mật",
    icon: Scale,
    permissions: ["settings.view"],
    group: "system",
  },
  {
    key: "audit-logs",
    href: "/dashboard/audit-logs",
    label: "Nhật ký truy cập",
    description: "Thao tác nhạy cảm và lượt xem dữ liệu y tế",
    icon: ScrollText,
    permissions: ["audit.view"],
    group: "system",
  },
  {
    key: "design-system",
    href: "/dashboard/design-system",
    label: "Thành phần giao diện",
    description: "Trang xem thử nền thiết kế mới của khu quản trị",
    icon: Palette,
    permissions: [],
    group: "system",
    unlisted: true,
  },
] as const;

export const dashboardRoleLabels: Record<DashboardRole, string> = {
  ADMIN: "Quản trị viên",
  STAFF: "Nhân viên tiếp nhận",
  DOCTOR: "Bác sĩ",
  PHARMACIST: "Dược sĩ",
};

export function isDashboardItemActive(item: DashboardNavItem, pathname: string) {
  return item.href === "/dashboard"
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function getVisibleDashboardItems(user: DashboardUser) {
  return dashboardNavItems.filter(
    (item) => item.permissions.length === 0 || can(user, ...item.permissions),
  );
}

// Mục hiện trong sidebar và tìm nhanh (bỏ các mục chỉ truy cập bằng đường dẫn).
export function getListedDashboardItems(user: DashboardUser) {
  return getVisibleDashboardItems(user)
    .filter((item) => !("unlisted" in item && item.unlisted))
    .map((item) =>
      // Bác sĩ và dược sĩ (không có quyền xem thống kê) có trang chủ riêng ("Việc của tôi") nên mục đầu mang đúng tên đó.
      item.href === "/dashboard" && user.role === "DOCTOR"
        ? { ...item, label: "Việc của tôi", description: "Ca khám, hồ sơ và đơn thuốc cần xử lý" }
        : item.href === "/dashboard" && can(user, "pharmacy.view") && !can(user, "stats.view")
          ? { ...item, label: "Việc của tôi", description: "Đơn chờ cấp và thuốc sắp hết" }
          : item,
    );
}

export function canAccessDashboardPath(user: DashboardUser, pathname: string) {
  return getVisibleDashboardItems(user).some((item) =>
    isDashboardItemActive(item, pathname),
  );
}

export function getDashboardNavItem(pathname: string) {
  return [...dashboardNavItems]
    .sort((left, right) => right.href.length - left.href.length)
    .find((item) => isDashboardItemActive(item, pathname));
}
