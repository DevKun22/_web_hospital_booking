"use client";

import {
  CircleHelp,
  Clock3,
  ListChecks,
  MapPin,
  Menu,
  Moon,
  Phone,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppDownload, AppDownloadRow } from "@/components/public/app-download";
import { SheetLinks, SheetRow, sheetRowClass, type SheetLink } from "@/components/public/bottom-nav-bar";
import { SERVICE_LINKS } from "@/components/public/public-bottom-nav";
import { MobileSheet } from "@/components/public/mobile-sheet";
import { ServiceNavInline, ServiceNavProgress, useServiceNav } from "@/components/public/public-sub-nav";
import { HeaderAccount, MobileAccountRow } from "@/components/public/header-account";
import { HeaderSearchButton } from "@/components/public/header-search-button";
import { lazyOverlay } from "@/lib/lazy-overlay";
import { loadOptionalPatientSession, PATIENT_APPOINTMENTS_PATH, patientSessionQueryKey } from "@/lib/patient-session-client";
import { openPublicChatbot } from "@/lib/public-ui-events";
import { handleSamePageClick } from "@/lib/scroll-top";
import { useTheme } from "@/lib/theme";
import type { SiteSettingsValue } from "@/lib/types";
import { BrandLogo } from "@/components/branding/brand-logo";
import { ProjectNoticeBar } from "@/components/public/project-notice-bar";
import { BRAND_NAME } from "@/lib/brand";
import { usePublicPathname } from "@/lib/use-public-pathname";


// Menu chỉ giữ những gì chưa có trên màn hình: tìm kiếm nằm ở đầu trang; dịch vụ, đặt lịch, lịch hẹn nằm ở thanh dưới.
const MENU_LINKS: SheetLink[] = [
  { href: "/huong-dan/dat-lich", label: "Quy trình đặt lịch", hint: "Các bước từ đặt tới khám", icon: ListChecks },
  { href: "/hoi-dap", label: "Câu hỏi thường gặp", hint: "Giải đáp nhanh trước khi khám", icon: CircleHelp },
  { href: "/ho-tro", label: "Hỗ trợ và liên hệ", hint: "Địa chỉ, giờ làm việc", icon: MapPin },
];

const homeNavItem = { href: "/", label: "Trang chủ", aliases: [] as string[] };

const isActivePath = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

function PrimaryNavLink({ item, pathname, suppressHome = false }: { item: { href: string; label: string; aliases: string[] }; pathname: string; suppressHome?: boolean }) {
  const active = item.href === "/" ? pathname === "/" && !suppressHome : isActivePath(pathname, item.href) || item.aliases.some((href) => isActivePath(pathname, href));
  return (
    <Link
      href={item.href}
      onClick={(event) => handleSamePageClick(event, pathname, item.href)}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${active ? "text-[var(--public-primary)]" : "text-[var(--public-text-soft)] hover:text-[var(--public-primary)]"}`}
    >
      {item.label}
    </Link>
  );
}

// Hai khung ít khi dùng nên không nằm trong mã tải đầu trang; tải trước lúc trang rảnh để mở không bị chờ.
const HeaderSearch = lazyOverlay(() => import("@/components/public/header-search").then((module) => module.default));
const PatientLoginDialog = lazyOverlay(() => import("@/components/patient/patient-login-dialog").then((module) => module.PatientLoginDialog));

/** Công tắc nền tối trong menu điện thoại. */
function ThemeSwitchRow() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  return (
    <button type="button" role="switch" aria-checked={dark} onClick={toggleTheme} className={sheetRowClass()}>
      <SheetRow icon={Moon} label="Nền tối" />
      <span aria-hidden="true" className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${dark ? "bg-[var(--public-solid)]" : "bg-[var(--public-muted)]"}`}>
        <span className={`h-5 w-5 rounded-full bg-[#fff] transition-transform ${dark ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}

/** Nút đổi giao diện sáng/tối cho thanh phụ nền xanh (nút dùng chung có nền sáng nên không hợp ở đây). */
function TopBarThemeButton() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  const label = dark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={dark}
      title={label}
      className="inline-flex h-7 w-7 items-center justify-center rounded text-white/85 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
    >
      {dark ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

// Header công khai: thanh phụ (liên hệ, giờ làm việc, tiện ích) và thanh chính (logo, điều hướng có menu con, tìm kiếm, lối vào cổng người khám, nút đặt lịch).
// Dưới 1280px chỉ còn thanh chính gọn với nút menu; từ 1024px không có thanh dưới thì menu liệt kê thêm dịch vụ, tài khoản và đặt lịch.
export function PublicSiteHeader({ settings }: { settings: SiteSettingsValue | null }) {
  const pathname = usePublicPathname();
  const serviceNav = useServiceNav(pathname);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  // Mép dưới thanh đầu trang lúc mở, để khung tìm kiếm nằm ngay dưới và thanh vẫn bấm được.
  const [searchAnchor, setSearchAnchor] = useState({ top: 0, right: 0 });
  const openSearch = useCallback(() => {
    const header = headerRef.current;
    const button = [...(header?.querySelectorAll(".search-peek") ?? [])].map((item) => item.getBoundingClientRect()).find((item) => item.width);
    setSearchAnchor({
      top: Math.max(0, Math.round(header?.getBoundingClientRect().bottom ?? 0)),
      right: button ? Math.round(document.documentElement.clientWidth - button.right) : 0,
    });
    setSearchOpen(true);
  }, []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const searchButton = { open: searchOpen, peek: pathname === "/", onToggle: () => (searchOpen ? closeSearch() : openSearch()), onPreload: () => void HeaderSearch.preload() };
  const patientSessionQuery = useQuery({
    queryKey: patientSessionQueryKey,
    queryFn: loadOptionalPatientSession,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  // Popup đăng nhập mở từ "Tra cứu lịch hẹn"; đăng nhập xong thì vào danh sách lịch hẹn.
  const router = useRouter();
  const [loginOpen, setLoginOpen] = useState(false);
  const closeLogin = useCallback(() => setLoginOpen(false), []);
  // Chưa đăng nhập thì "Tra cứu lịch hẹn" mở popup thay vì chuyển sang trang đăng nhập.
  const onLookupClick = (event: React.MouseEvent) => {
    if (patientSessionQuery.data !== null) return;
    event.preventDefault();
    setLoginOpen(true);
  };
  // Chỉ hiện số điện thoại khi cơ sở đã cấu hình; không dùng số giả để lấp chỗ trống.
  const hotline = settings?.hotline?.trim() || settings?.emergencyHotline?.trim() || "";
  const workingHours = settings?.workingHours?.trim() || "";
  const address = settings?.address?.trim() || "";

  useEffect(() => {
    if (!mobileOpen) return;

    document.documentElement.classList.add("public-menu-open");
    return () => document.documentElement.classList.remove("public-menu-open");
  }, [mobileOpen]);

  useEffect(() => {
    const preload = () => {
      void HeaderSearch.preload();
      void PatientLoginDialog.preload();
    };
    const hasIdle = "requestIdleCallback" in window;
    const handle = hasIdle ? window.requestIdleCallback(preload, { timeout: 6000 }) : window.setTimeout(preload, 4000);
    return () => (hasIdle ? window.cancelIdleCallback(handle) : window.clearTimeout(handle));
  }, []);

  // Phím "/" mở nhanh khung tìm kiếm khi đang không gõ vào ô nào.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      event.preventDefault();
      openSearch();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  const closeMenu = () => setMobileOpen(false);
  // Đợi menu đóng xong rồi mới mở khung Kun.
  const openKun = () => {
    closeMenu();
    window.setTimeout(() => openPublicChatbot(), 120);
  };

  return (
    <>
      <ProjectNoticeBar />
      <div className="hidden bg-[var(--dk-blue)] text-white xl:block">
        <div className="ui-container flex min-h-9 items-center justify-between gap-6 text-xs">
          <div className="flex min-w-0 items-center gap-5">
            <AppDownload compact />
            <span className="inline-flex shrink-0 items-center gap-1.5 text-white/90">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              {workingHours || "Đặt lịch trước để được phục vụ tốt hơn"}
            </span>
            {address ? (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-white/90">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-[28rem] truncate">{address}</span>
              </span>
            ) : null}
          </div>
          <nav aria-label="Liên kết tiện ích" className="flex shrink-0 items-center gap-1 text-white/90">
            <Link prefetch={false} href="/huong-dan/dat-lich" className="rounded px-2 py-1 hover:bg-white/15 hover:text-white">Hướng dẫn đặt lịch</Link>
            <Link prefetch={false} href="/hoi-dap" className="rounded px-2 py-1 hover:bg-white/15 hover:text-white">Hỏi đáp</Link>
            <Link prefetch={false} href="/ho-tro" className="rounded px-2 py-1 hover:bg-white/15 hover:text-white">Liên hệ</Link>
            <span aria-hidden="true" className="mx-1 h-4 w-px bg-white/30" />
            <TopBarThemeButton />
          </nav>
        </div>
      </div>

      <header ref={headerRef} className="sticky top-0 z-[var(--z-header)] border-b border-[var(--public-border)] bg-[var(--public-surface)] shadow-[0_1px_0_rgba(23,43,77,0.05)] backdrop-blur-xl">
        <div className="ui-container flex min-h-14 items-center gap-3 py-1.5 xl:min-h-[4.25rem] xl:gap-6 xl:py-2">
          <Link href="/" onClick={(event) => { setMobileOpen(false); handleSamePageClick(event, pathname, "/"); }} className="group flex shrink-0 items-center" aria-label={`${BRAND_NAME} - Trang chủ`}>
            <BrandLogo variant="horizontal" size="md" />
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden min-w-0 flex-1 items-center gap-1 xl:flex">
            <PrimaryNavLink item={homeNavItem} pathname={pathname} suppressHome={Boolean(serviceNav.active)} />
            <ServiceNavInline nav={serviceNav} />
          </nav>

          <div className="ml-auto hidden items-center gap-1.5 xl:flex">
            <HeaderSearchButton hint="Tìm bác sĩ, khoa" {...searchButton} />
            <HeaderAccount user={patientSessionQuery.data} pending={patientSessionQuery.isPending} onLookup={onLookupClick} />
            <Link prefetch={false}
              href="/dat-lich"
              className="public-button-primary inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2 text-sm font-semibold"
            >
              Đặt lịch khám
            </Link>
          </div>

          <div className="ml-auto flex items-center gap-1.5 xl:hidden">
            <HeaderSearchButton hint="Tìm kiếm" {...searchButton} />
            <button
              type="button"
              onClick={() => setMobileOpen((current) => !current)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--public-border)] text-[var(--public-text-soft)] transition hover:bg-[var(--public-surface-muted)]"
              aria-label={mobileOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={mobileOpen}
              aria-controls="public-site-mobile-navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <ServiceNavProgress home={serviceNav.home} />

      </header>

      <MobileSheet open={mobileOpen} onClose={closeMenu} title="Menu">
        <nav id="public-site-mobile-navigation" aria-label="Điều hướng trên điện thoại">
          <div className="hidden lg:block">
            <SheetLinks links={SERVICE_LINKS} pathname={pathname} onNavigate={closeMenu} />
            <MobileAccountRow user={patientSessionQuery.data} onNavigate={closeMenu} onLookup={onLookupClick} />
          </div>
          <SheetLinks links={MENU_LINKS} pathname={pathname} onNavigate={closeMenu} />
          <div className="mt-1 space-y-1">
            <AppDownloadRow />
            <ThemeSwitchRow />
          </div>
          <div className={`grid gap-2 pt-3 ${hotline ? "grid-cols-2" : "grid-cols-1"}`}>
            {hotline ? (
              <a href={`tel:${hotline}`} className="public-button-secondary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold">
                <Phone className="h-4 w-4" aria-hidden="true" />
                Gọi hỗ trợ
              </a>
            ) : null}
            <button type="button" onClick={openKun} className="public-button-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 !text-sm font-semibold">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Hỏi Kun
            </button>
          </div>
          <Link prefetch={false} href="/dat-lich" onClick={closeMenu} className="public-button-primary mt-2 hidden min-h-12 items-center justify-center rounded-xl px-3 text-sm font-semibold lg:flex">
            Đặt lịch khám
          </Link>
        </nav>
      </MobileSheet>
      {searchOpen ? <HeaderSearch anchor={searchAnchor} onClose={closeSearch} /> : null}
      {loginOpen ? (
        <PatientLoginDialog
          open
          onClose={closeLogin}
          onSuccess={() => {
            setLoginOpen(false);
            router.push(PATIENT_APPOINTMENTS_PATH);
          }}
        />
      ) : null}
    </>
  );
}
