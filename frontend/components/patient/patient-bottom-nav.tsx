"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Home, LogOut, UserRound } from "lucide-react";
import { BottomNavBar, SheetLinks, type SheetLink } from "@/components/public/bottom-nav-bar";
import { MobileSheet } from "@/components/public/mobile-sheet";
import { isPortalPathActive, PORTAL_GROUPS, PORTAL_HOME } from "@/features/portal/nav";

const [VISITS, ACCOUNT] = PORTAL_GROUPS;
// Thông báo đã có chuông ở đầu trang nên không lặp lại ở đây.
const PERSONAL = ACCOUNT.items.filter((item) => !item.showUnread);
const SHEET_LINKS: SheetLink[] = [...PERSONAL, { href: "/", label: "Về trang chủ", hint: "Bác sĩ, gói khám, kiến thức", icon: Home }];

// Thanh dưới của cổng tài khoản trên điện thoại: chỉ gồm việc của tài khoản; mục ít dùng nằm trong tấm "Cá nhân".
export function PatientBottomNav({ onLogout }: { onLogout: () => void }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <BottomNavBar
        label="Điều hướng tài khoản"
        pathname={pathname}
        items={[
          ...[PORTAL_HOME, ...VISITS.items].map((item) => ({
            key: item.href,
            label: item.tabLabel ?? item.label,
            icon: item.icon,
            href: item.href,
            active: isPortalPathActive(pathname, item.href),
          })),
          { key: "personal", label: "Cá nhân", icon: UserRound, active: PERSONAL.some((item) => isPortalPathActive(pathname, item.href)), expanded: open, onOpen: () => setOpen(true) },
        ]}
      />
      <MobileSheet open={open} onClose={close} title="Cá nhân">
        <SheetLinks links={SHEET_LINKS} pathname={pathname} onNavigate={close} />
        <button
          type="button"
          onClick={() => { close(); onLogout(); }}
          className="mt-2 flex min-h-14 w-full items-center gap-3 border-t border-[var(--public-divider)] px-3 pt-2 text-base font-medium text-[var(--public-danger)]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center" aria-hidden="true"><LogOut className="h-5 w-5" /></span>
          Đăng xuất
        </button>
      </MobileSheet>
    </>
  );
}
