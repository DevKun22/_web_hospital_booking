"use client";

import { CalendarCheck, ChevronDown, ChevronRight, LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useUnreadNotificationCount } from "@/features/portal/hooks";
import { PORTAL_GROUPS, PORTAL_HOME, type PortalNavItem } from "@/features/portal/nav";
import { endPatientSession } from "@/lib/patient-auth";
import { PATIENT_LOGIN_LOOKUP_HREF } from "@/lib/patient-session-client";
import type { PatientUser } from "@/lib/patient-portal-types";

// Lối vào cổng người khám ở đầu trang: khách thấy "Tra cứu lịch hẹn" (mở popup đăng nhập), người đã đăng nhập thấy một nút tài khoản mở menu.
// `user`: undefined là đang kiểm tra phiên, null là khách.

const nameParts = (fullName: string) => fullName.trim().split(/\s+/).filter(Boolean);
const initials = (fullName: string) => {
  const parts = nameParts(fullName);
  if (!parts.length) return "NK";
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("vi-VN");
  return `${parts[0][0]}${parts.at(-1)?.[0] || ""}`.toLocaleUpperCase("vi-VN");
};
const givenName = (fullName: string) => nameParts(fullName).at(-1) || "Người khám";

function Avatar({ user, unread }: { user: PatientUser; unread: number }) {
  return (
    <span className="relative h-8 w-8 shrink-0" aria-hidden="true">
      {user.avatar ? (
        <span className="relative block h-8 w-8 overflow-hidden rounded-full border border-[var(--public-border)] bg-[var(--public-primary-soft)]">
          <Image src={user.avatar} alt="" fill sizes="32px" quality={70} className="object-cover" />
        </span>
      ) : (
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--public-solid)] text-xs font-semibold text-white">{initials(user.fullName)}</span>
      )}
      {unread > 0 ? <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--public-danger)] ring-2 ring-[var(--public-surface)]" /> : null}
    </span>
  );
}

const ROW = "flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-sm text-[var(--public-text-soft)] transition-colors hover:bg-[var(--public-surface-muted)] hover:text-[var(--public-primary)]";

function MenuLink({ item, label, unread, onClick }: { item: PortalNavItem; label?: string; unread: number; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <li>
      <Link prefetch={false} href={item.href} onClick={onClick} className={ROW}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{label ?? item.label}</span>
        {item.showUnread && unread > 0 ? (
          <span className="rounded-full bg-[var(--public-danger)] px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums text-white" aria-label={`${unread} thông báo chưa đọc`}>
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function AccountMenu({ user }: { user: PatientUser }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const unread = useUnreadNotificationCount(true).data ?? 0;
  // Ghi lại trang lúc mở: chuyển trang thì menu tự đóng, không cần đặt lại trạng thái.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  const close = () => setOpenOn(null);
  const [appointments, ...records] = PORTAL_GROUPS[0].items;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenOn(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenOn(null);
      buttonRef.current?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        // Tab ra khỏi menu thì đóng.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) close();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpenOn(open ? null : pathname)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Tài khoản của ${user.fullName}${unread > 0 ? `, ${unread} thông báo chưa đọc` : ""}`}
        className="public-button-secondary inline-flex min-h-11 items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-3 text-sm font-semibold"
      >
        <Avatar user={user} unread={unread} />
        <span className="max-w-24 truncate">{givenName(user.fullName)}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open ? (
        <div id={panelId} className="header-menu-in absolute right-0 top-[calc(100%+0.5rem)] z-[var(--z-popover)] w-72 overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] shadow-xl">
          <div className="border-b border-[var(--public-divider)] px-4 py-3">
            <p className="truncate text-sm font-semibold text-[var(--public-ink)]">{user.fullName}</p>
            {user.email ? <p className="truncate text-xs text-[var(--public-muted)]">{user.email}</p> : null}
          </div>
          <nav aria-label="Tài khoản người khám">
            <ul className="border-b border-[var(--public-divider)] py-1">
              <li>
                <Link href={appointments.href} onClick={close} className={`${ROW} bg-[var(--public-primary-soft)] font-semibold text-[var(--public-primary-dark)]`}>
                  <appointments.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Lịch hẹn của tôi
                </Link>
              </li>
              {records.map((item) => <MenuLink key={item.href} item={item} unread={unread} onClick={close} />)}
            </ul>
            <ul className="border-b border-[var(--public-divider)] py-1">
              {PORTAL_GROUPS[1].items.map((item) => <MenuLink key={item.href} item={item} unread={unread} onClick={close} />)}
              <MenuLink item={PORTAL_HOME} label="Tổng quan tài khoản" unread={unread} onClick={close} />
            </ul>
          </nav>
          <button type="button" onClick={() => { close(); void endPatientSession(queryClient); }} className={`${ROW} py-3 hover:bg-[var(--public-danger-soft)] hover:text-[var(--public-danger)]`}>
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-sm">Đăng xuất</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function HeaderAccount({ user, pending, onLookup }: { user: PatientUser | null | undefined; pending: boolean; onLookup: (event: MouseEvent) => void }) {
  // Đang kiểm tra phiên: giữ chỗ để nút không đổi chữ ngay trước mắt người đã đăng nhập.
  if (pending) return <span className="skeleton-shimmer inline-block h-11 w-40 rounded-lg" aria-hidden="true" />;
  if (user) return <AccountMenu user={user} />;
  return (
    <Link prefetch={false} href={PATIENT_LOGIN_LOOKUP_HREF} onClick={onLookup} aria-haspopup="dialog" className="public-button-secondary inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold">
      <CalendarCheck className="h-4 w-4" aria-hidden="true" />
      Tra cứu lịch hẹn
    </Link>
  );
}

/** Một dòng duy nhất trong menu điện thoại và máy tính bảng. */
export function MobileAccountRow({ user, onLookup, onNavigate }: { user: PatientUser | null | undefined; onLookup: (event: MouseEvent) => void; onNavigate: () => void }) {
  return (
    <Link
      href={user ? PORTAL_HOME.href : PATIENT_LOGIN_LOOKUP_HREF}
      onClick={(event) => { onNavigate(); if (!user) onLookup(event); }}
      className="flex min-h-14 w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-[var(--public-text-soft)] hover:bg-[var(--public-surface-muted)]"
    >
      {user ? (
        <Avatar user={user} unread={0} />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--public-primary-soft)] text-[var(--public-primary)]" aria-hidden="true"><CalendarCheck className="h-4 w-4" /></span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{user ? `Chào, ${givenName(user.fullName)}` : "Tra cứu lịch hẹn"}</span>
        <span className="block truncate text-xs font-normal text-[var(--public-muted)]">{user ? "Mở tài khoản, lịch và hồ sơ" : "Đăng nhập bằng email để xem lịch"}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
    </Link>
  );
}
