"use client";

import {
  Clock3,
  MapPin,
  Menu,
  Moon,
  Phone,
  Search,
  Sun,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { MobileSheet } from "@/components/public/mobile-sheet";
import { ServiceNavInline, ServiceNavProgress, useServiceNav } from "@/components/public/public-sub-nav";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { HeaderAccount, MobileAccountRow } from "@/components/public/header-account";
import { loadOptionalPatientSession, PATIENT_APPOINTMENTS_PATH, patientSessionQueryKey } from "@/lib/patient-session-client";
import { openPublicChatbot } from "@/lib/public-ui-events";
import { handleSamePageClick } from "@/lib/scroll-top";
import { useTheme } from "@/lib/theme";
import type { SiteSettingsValue } from "@/lib/types";
import { BrandLogo } from "@/components/branding/brand-logo";
import { ProjectNoticeBar } from "@/components/public/project-notice-bar";
import { BRAND_NAME } from "@/lib/brand";
import { usePublicPathname } from "@/lib/use-public-pathname";


// Dưới 1024px bốn danh mục dịch vụ nằm ở nhóm "Dịch vụ" của thanh dưới nên menu chỉ giữ Hỗ trợ; từ 1024px (thanh dưới ẩn) menu liệt kê đủ.
const mobileNavItems = [
  { href: "/chuyen-khoa", label: "Chuyên khoa", aliases: [], serviceLink: true },
  { href: "/bac-si", label: "Bác sĩ", aliases: [], serviceLink: true },
  { href: "/goi-kham", label: "Gói khám", aliases: [], serviceLink: true },
  { href: "/kien-thuc", label: "Kiến thức", aliases: [], serviceLink: true },
  { href: "/huong-dan/dat-lich", label: "Quy trình", aliases: [], serviceLink: false },
  { href: "/ho-tro", label: "Hỗ trợ", aliases: ["/hoi-dap"], serviceLink: false },
] as const;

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

// Hai khung ít khi dùng nên chỉ tải mã khi bấm lần đầu; rê chuột hoặc chạm vào nút thì tải trước để mở không bị chờ.
const loadHeaderSearch = () => import("@/components/public/header-search");
const loadLoginDialog = () => import("@/components/patient/patient-login-dialog").then((module) => module.PatientLoginDialog);
const HeaderSearch = dynamic(loadHeaderSearch, { ssr: false });
const PatientLoginDialog = dynamic(loadLoginDialog, { ssr: false });

/** Kính lúp xoay thành dấu đóng khi khung tìm kiếm mở. */
function SearchToggleIcon({ open }: { open: boolean }) {
  return (
    <span className={`inline-flex transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}>
      {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Search className="h-5 w-5" aria-hidden="true" />}
    </span>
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
// Dưới 1280px chỉ còn thanh chính gọn với nút menu; menu điện thoại liệt kê đủ mục và lối vào.
export function PublicSiteHeader({ settings }: { settings: SiteSettingsValue | null }) {
  const pathname = usePublicPathname();
  const serviceNav = useServiceNav(pathname);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  // Mép dưới thanh đầu trang lúc mở, để khung tìm kiếm nằm ngay dưới và thanh vẫn bấm được.
  const [searchTop, setSearchTop] = useState(0);
  const openSearch = useCallback(() => {
    setSearchTop(Math.max(0, Math.round(headerRef.current?.getBoundingClientRect().bottom ?? 0)));
    setSearchOpen(true);
  }, []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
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

  // Khung tìm kiếm được tải trước khi trang rảnh để bấm vào là mở ngay, không chờ tải mã.
  useEffect(() => {
    const hasIdle = "requestIdleCallback" in window;
    const handle = hasIdle ? window.requestIdleCallback(() => void loadHeaderSearch(), { timeout: 6000 }) : window.setTimeout(() => void loadHeaderSearch(), 4000);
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

  const openConsultation = () => {
    setMobileOpen(false);
    window.setTimeout(() => openPublicChatbot(), mobileOpen ? 120 : 0);
  };

  return (
    <>
      <ProjectNoticeBar />
      <div className="hidden bg-[var(--dk-blue)] text-white xl:block">
        <div className="ui-container flex min-h-9 items-center justify-between gap-6 text-xs">
          <div className="flex min-w-0 items-center gap-5">
            {hotline ? (
              <a href={`tel:${hotline}`} className="inline-flex shrink-0 items-center gap-1.5 font-medium tabular-nums hover:underline">
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {hotline}
              </a>
            ) : null}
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
            <button
              type="button"
              onClick={() => (searchOpen ? closeSearch() : openSearch())}
              onPointerEnter={() => void loadHeaderSearch()}
              aria-label={searchOpen ? "Đóng ô tìm kiếm" : "Tìm bác sĩ, chuyên khoa, gói khám"}
              aria-expanded={searchOpen}
              aria-controls="public-header-search"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--public-text-soft)] transition hover:bg-[var(--public-surface-muted)] hover:text-[var(--public-primary)]"
            >
              <SearchToggleIcon open={searchOpen} />
            </button>
            <HeaderAccount user={patientSessionQuery.data} pending={patientSessionQuery.isPending} onLookup={onLookupClick} />
            <Link prefetch={false}
              href="/dat-lich"
              className="public-button-primary inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2 text-sm font-semibold"
            >
              Đặt lịch khám
            </Link>
          </div>

          <div className="ml-auto flex items-center gap-1.5 xl:hidden">
            <button
              type="button"
              onClick={() => (searchOpen ? closeSearch() : openSearch())}
              onPointerEnter={() => void loadHeaderSearch()}
              aria-label={searchOpen ? "Đóng ô tìm kiếm" : "Tìm bác sĩ, chuyên khoa, gói khám"}
              aria-expanded={searchOpen}
              aria-controls="public-header-search"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--public-text-soft)] transition hover:bg-[var(--public-surface-muted)]"
            >
              <SearchToggleIcon open={searchOpen} />
            </button>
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

      <MobileSheet open={mobileOpen} onClose={() => setMobileOpen(false)} title="Menu">
        <nav id="public-site-mobile-navigation" aria-label="Điều hướng trên điện thoại" className="mt-1 space-y-1">
          {mobileNavItems.map((item) => {
            const active = isActivePath(pathname, item.href) || item.aliases.some((href) => isActivePath(pathname, href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`min-h-12 rounded-xl px-4 py-3 text-sm font-medium ${item.serviceLink ? "hidden lg:block" : "block"} ${
                  active
                    ? "bg-[var(--public-primary-soft)] text-[var(--public-primary-dark)]"
                    : "text-[var(--public-text-soft)] hover:bg-[var(--public-surface-muted)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link prefetch={false} href="/tim-kiem" onClick={() => setMobileOpen(false)} className="block min-h-12 rounded-xl px-4 py-3 text-sm font-medium text-[var(--public-text-soft)] hover:bg-[var(--public-surface-muted)]">
            Tìm kiếm dịch vụ
          </Link>
          <MobileAccountRow user={patientSessionQuery.data} onNavigate={() => setMobileOpen(false)} onLookup={onLookupClick} />
          <ThemeToggle showLabel className="w-full justify-start px-4" />
          <button
            type="button"
            onClick={openConsultation}
            className="block min-h-12 w-full rounded-xl px-4 py-3 text-left text-sm font-medium text-[var(--public-text-soft)] hover:bg-[var(--public-surface-muted)]"
          >
            Tư vấn trực tuyến
          </button>
          <div className={`grid gap-2 pt-3 ${hotline ? "grid-cols-2" : "grid-cols-1"}`}>
            {hotline ? (
              <a href={`tel:${hotline}`} className="public-button-secondary inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold">
                <Phone className="h-4 w-4" aria-hidden="true" />
                Gọi hỗ trợ
              </a>
            ) : null}
            <Link prefetch={false} href="/dat-lich" onClick={() => setMobileOpen(false)} className="public-button-primary inline-flex min-h-12 items-center justify-center rounded-xl px-3 text-sm font-semibold">
              Đặt lịch
            </Link>
          </div>
        </nav>
      </MobileSheet>
      {searchOpen ? <HeaderSearch top={searchTop} onClose={closeSearch} /> : null}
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
