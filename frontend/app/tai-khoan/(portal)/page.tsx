"use client";

import Link from "next/link";
import { CalendarPlus, ChevronRight, FileHeart, LogOut, ReceiptText } from "lucide-react";
import { DateBlock, doctorLine, StatusChip, timeRange } from "@/components/patient/appointment-parts";
import { PersonName } from "@/components/patient/person-tag";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { usePatientInvoices, usePortalOverview, useUnreadNotificationCount } from "@/features/portal/hooks";
import { appointmentStart, isUpcomingAppointment } from "@/lib/appointment-time";
import { PORTAL_GROUPS } from "@/features/portal/nav";
import { formatMoney, formatShortDate } from "@/lib/format";
import { usePatientAuth } from "@/lib/patient-auth";
import type { PatientAppointment, PatientMedicalRecord } from "@/lib/patient-portal-types";
import { ACTIVE_APPOINTMENT_STATUSES } from "@/lib/patient-status";
import { useRouter } from "next/navigation";

const RECENT_RESULT_DAYS = 14;

const UPCOMING_LIMIT = 3;

// Lịch sắp tới của mọi người khám trong tài khoản, gần nhất trước.
function findUpcoming(items: PatientAppointment[]) {
  const now = new Date();
  return items
    .filter((item) => isUpcomingAppointment(item, now))
    .sort((a, b) => appointmentStart(a).getTime() - appointmentStart(b).getTime())
    .slice(0, UPCOMING_LIMIT);
}

// Kết quả khám được công bố trong vài ngày gần đây thì nhắc xem.
function findRecentResult(records: PatientMedicalRecord[]) {
  const now = Date.now();
  return records.find((record) => {
    const published = record.publishedAt ? Date.parse(record.publishedAt) : 0;
    return published > 0 && now - published < RECENT_RESULT_DAYS * 86_400_000;
  });
}

export default function PatientPortalPage() {
  const router = useRouter();
  const { user, logout } = usePatientAuth();
  const query = usePortalOverview();
  const unread = useUnreadNotificationCount(true).data ?? 0;

  const refunds = (usePatientInvoices().data ?? []).filter((item) => item.refundPending);

  if (query.isLoading) return <PatientPageLoading label="Đang tải tổng quan..." />;
  if (query.isError || !query.data) {
    return <PatientPageError message={query.error instanceof Error ? query.error.message : "Vui lòng thử lại."} onRetry={() => query.refetch()} />;
  }

  const data = query.data;
  const [upcoming, ...laterUpcoming] = findUpcoming(data.appointments.items);
  const unpaid = data.invoices.items.find((item) => item.status === "UNPAID" || item.supplementDue);
  const recentResult = findRecentResult(data.medicalRecords.items);
  const history = data.appointments.items.filter((item) => !ACTIVE_APPOINTMENT_STATUSES.has(item.status)).slice(0, 3);
  const refundTotal = refunds.reduce((sum, item) => sum + (item.refundPending ?? 0), 0);
  const todo = [
    refundTotal > 0 && { key: "refund", href: refunds.length > 1 ? "/tai-khoan/hoa-don" : `/tai-khoan/hoa-don/${refunds[0].id}`, icon: ReceiptText, title: "Bạn được hoàn tiền thuốc", note: "Đến quầy thu ngân và đọc mã hóa đơn để nhận", trailing: formatMoney(refundTotal), warn: false },
    unpaid && { key: "invoice", href: data.invoices.total > 1 ? "/tai-khoan/hoa-don" : `/tai-khoan/hoa-don/${unpaid.id}`, icon: ReceiptText, title: data.invoices.total > 1 ? `${data.invoices.total} hóa đơn chờ thanh toán` : "Hóa đơn chờ thanh toán", note: data.invoices.total > 1 ? "Mở danh sách để xem và thanh toán" : `${unpaid.appointment.patientName ? `Của ${unpaid.appointment.patientName} · ` : ""}${unpaid.invoiceCode} · ${unpaid.appointment.department.name}`, trailing: data.invoices.total > 1 ? "" : formatMoney(unpaid.supplementDue || unpaid.finalAmount), warn: true },
    recentResult && { key: "result", href: `/tai-khoan/ho-so-suc-khoe/ket-qua/${recentResult.id}`, icon: FileHeart, title: "Có kết quả khám mới", note: `${recentResult.appointment.patientName ? `Của ${recentResult.appointment.patientName} · ` : ""}${recentResult.recordCode} · công bố ${formatShortDate(recentResult.publishedAt)}`, trailing: "", warn: false },
  ].filter(Boolean) as Array<{ key: string; href: string; icon: typeof FileHeart; title: string; note: string; trailing: string; warn: boolean }>;

  const handleLogout = async () => {
    await logout();
    router.replace("/tai-khoan/dang-nhap");
  };

  return (
    <div className="space-y-7">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[var(--public-muted)]">Xin chào</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{user?.fullName}</h1>
        </div>
        <Link href="/dat-lich" className="public-button-primary hidden min-h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold sm:inline-flex">
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Đặt lịch mới
        </Link>
      </header>

      <nav aria-label="Các mục trong tài khoản" className="!mt-4 lg:hidden">
        <ul className="grid grid-cols-3 gap-2">
          {PORTAL_GROUPS.flatMap((group) => group.items).map((item) => {
            const Icon = item.icon;
            const count = item.showUnread ? unread : item.href === "/tai-khoan/hoa-don" && unpaid ? data.invoices.total : 0;
            return (
              <li key={item.href}>
                <Link href={item.href} className="flex h-full min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] px-1 py-2.5 text-center text-xs font-semibold leading-tight hover:bg-[var(--public-surface-muted)]">
                  <span className="relative">
                    <Icon className="h-6 w-6 text-[var(--public-primary)]" aria-hidden="true" />
                    {count > 0 ? <span className="absolute -right-3.5 -top-1.5 min-w-5 rounded-full bg-[var(--public-danger)] px-1 text-[11px] font-bold leading-5 tabular-nums text-white">{count > 99 ? "99+" : count}<span className="sr-only"> mục đang chờ</span></span> : null}
                  </span>
                  {item.shortLabel ?? item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {todo.length ? (
        <section aria-labelledby="todo-heading">
          <h2 id="todo-heading" className="mb-2 text-sm font-semibold text-[var(--public-muted)]">Cần làm</h2>
          <ul className="divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
            {todo.map(({ key, href, icon: Icon, title, note, trailing, warn }) => (
              <li key={key}>
                <Link href={href} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-[var(--public-surface-muted)]">
                  <Icon className={`h-5 w-5 shrink-0 ${warn ? "text-[var(--public-warning)]" : "text-[var(--public-primary)]"}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block truncate text-xs text-[var(--public-muted)]">{note}</span>
                  </span>
                  {trailing ? <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--public-warning)]">{trailing}</span> : null}
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="mb-2 text-sm font-semibold text-[var(--public-muted)]">Lịch sắp tới</h2>
        {upcoming ? (
          <div className="rounded-xl border-2 border-[var(--public-primary)] bg-[var(--public-surface)] p-4 sm:p-5">
            <div className="flex items-start gap-4">
              <DateBlock date={upcoming.appointmentDate} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 font-bold"><PersonName item={upcoming} /></p>
                  <StatusChip status={upcoming.status} />
                </div>
                <p className="mt-1 text-lg font-bold tabular-nums">{timeRange(upcoming)}, {formatShortDate(upcoming.appointmentDate)}</p>
                <p className="font-medium">{doctorLine(upcoming)}</p>
                <p className="text-sm text-[var(--public-muted)]">{upcoming.department.name}{upcoming.package ? ` · ${upcoming.package.name}` : ""} · Mã {upcoming.bookingCode}</p>
              </div>
            </div>
            <Link href={`/tai-khoan/lich-hen/${upcoming.id}`} className="public-button-secondary mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold sm:w-auto">
              Xem chi tiết
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] px-4 py-3">
            <p className="text-sm font-semibold">Bạn chưa có lịch khám sắp tới</p>
            <Link href="/dat-lich" className="public-button-primary inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Đặt lịch khám
            </Link>
          </div>
        )}
        {laterUpcoming.length ? (
          <ul className="mt-2 divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
            {laterUpcoming.map((item) => (
              <li key={item.id}>
                <Link href={`/tai-khoan/lich-hen/${item.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-[var(--public-surface-muted)]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold"><PersonName item={item} /></span>
                    <span className="block truncate text-xs text-[var(--public-muted)]">{timeRange(item)}, {formatShortDate(item.appointmentDate)} · {item.department.name}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {history.length ? (
        <section aria-labelledby="history-heading">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="history-heading" className="text-sm font-semibold text-[var(--public-muted)]">Lịch gần đây</h2>
            <Link href="/tai-khoan/lich-hen" className="text-sm font-semibold text-[var(--public-primary)] underline underline-offset-4">Xem tất cả</Link>
          </div>
          <ul className="divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]">
            {history.map((item) => (
              <li key={item.id}>
                <Link href={`/tai-khoan/lich-hen/${item.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--public-surface-muted)]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{item.patientName} · {doctorLine(item)}</span>
                    <span className="block text-xs text-[var(--public-muted)]">{formatShortDate(item.appointmentDate)} · {item.department.name}</span>
                  </span>
                  <StatusChip status={item.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <button type="button" onClick={handleLogout} className="lg:hidden flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-[var(--public-border)] text-sm font-semibold text-[var(--public-danger)] hover:bg-[var(--public-danger-soft)]">
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Đăng xuất
      </button>
    </div>
  );
}
