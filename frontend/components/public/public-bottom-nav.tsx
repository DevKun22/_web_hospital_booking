"use client";

import { useState } from "react";
import { BookOpenText, CalendarDays, CalendarPlus, Home, LayoutGrid, Package, Stethoscope, UserRound, UserRoundCheck } from "lucide-react";
import { BottomNavBar, SheetLinks, type SheetLink } from "@/components/public/bottom-nav-bar";
import { MobileSheet } from "@/components/public/mobile-sheet";
import { useKnownPatient } from "@/lib/patient-session-client";
import { usePublicPathname } from "@/lib/use-public-pathname";

export const SERVICE_LINKS: SheetLink[] = [
  { href: "/chuyen-khoa", label: "Chuyên khoa", hint: "Chọn khoa theo nhu cầu khám", icon: Stethoscope },
  { href: "/goi-kham", label: "Gói khám", hint: "Hạng mục và chi phí từng gói", icon: Package },
  { href: "/bac-si", label: "Bác sĩ", hint: "Tìm bác sĩ và giờ còn trống", icon: UserRoundCheck },
  { href: "/kien-thuc", label: "Kiến thức", hint: "Bài viết do bác sĩ duyệt", icon: BookOpenText },
];

// Thanh dưới của trang công khai: năm đích dùng nhiều nhất. Trong cổng tài khoản dùng thanh riêng (PatientBottomNav).
export function PublicBottomNav() {
  const pathname = usePublicPathname();
  const [servicesOpen, setServicesOpen] = useState(false);
  const isGuest = useKnownPatient() === null;
  // Khách đi thẳng tới trang đăng nhập, không ghé qua cổng rồi mới bị chuyển.
  const accountHref = (target: string) => (isGuest ? `/tai-khoan/dang-nhap?next=${target}` : target);
  const inServices = SERVICE_LINKS.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));

  return (
    <>
      <BottomNavBar
        label="Điều hướng chính"
        pathname={pathname}
        items={[
          { key: "home", label: "Trang chủ", icon: Home, href: "/", prefetch: false, active: pathname === "/" },
          { key: "services", label: "Dịch vụ", icon: LayoutGrid, active: inServices, expanded: servicesOpen, onOpen: () => setServicesOpen(true) },
          { key: "booking", label: "Đặt lịch", icon: CalendarPlus, href: "/dat-lich", prefetch: false, active: pathname.startsWith("/dat-lich"), highlight: true },
          // Trang tài khoản được tải sẵn để bấm là mở ngay; các mục còn lại chỉ tải khi bấm.
          { key: "appointments", label: "Lịch hẹn", icon: CalendarDays, href: accountHref("/tai-khoan/lich-hen"), active: false },
          { key: "account", label: "Tài khoản", icon: UserRound, href: accountHref("/tai-khoan"), active: pathname.startsWith("/tai-khoan") },
        ]}
      />
      <MobileSheet open={servicesOpen} onClose={() => setServicesOpen(false)} title="Dịch vụ">
        <SheetLinks links={SERVICE_LINKS} pathname={pathname} onNavigate={() => setServicesOpen(false)} />
      </MobileSheet>
    </>
  );
}
