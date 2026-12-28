"use client";

import Link from "next/link";
import { CalendarPlus, ChevronRight, FileHeart, LogOut, Pill, ReceiptText, type LucideIcon } from "lucide-react";
import { DateBlock, doctorLine, StatusChip, timeRange } from "@/components/patient/appointment-parts";
import { PersonName } from "@/components/patient/person-tag";
import { PatientPageError, PatientPageLoading } from "@/components/patient/patient-page-ui";
import { visitLinkHref } from "@/components/patient/related-links";
import { usePortalOverview, useUnreadNotificationCount } from "@/features/portal/hooks";
import { PORTAL_GROUPS } from "@/features/portal/nav";
import { formatMoney, formatShortDate } from "@/lib/format";
import { usePatientAuth } from "@/lib/patient-auth";
import type { OverviewTodo } from "@/lib/patient-portal-types";
import { useRouter } from "next/navigation";
import { VisitCodeButton } from "@/components/patient/visit-code";
import { appointmentNeedsCode } from "@/lib/visit-code";
import { isOverdueAppointment } from "@/lib/appointment-time";

const HEADING = "mb-2 text-sm font-semibold text-[var(--public-muted)]";
const LIST = "divide-y divide-[var(--public-divider)] overflow-hidden rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)]";
const ROW = "flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-[var(--public-surface-muted)]";

const TARGETS: Record<OverviewTodo["target"]["kind"], { icon: LucideIcon; one: string; all: string }> = {
  invoice: { icon: ReceiptText, one: "/tai-khoan/hoa-don/", all: "/tai-khoan/hoa-don" },
  prescription: { icon: Pill, one: "/tai-khoan/ho-so-suc-khoe/don-thuoc/", all: "/tai-khoan/ho-so-suc-khoe?tab=prescriptions" },
  record: { icon: FileHeart, one: "/tai-khoan/ho-so-suc-khoe/ket-qua/", all: "/tai-khoan/ho-so-suc-khoe" },
};
const NEEDS_PAYMENT = new Set<OverviewTodo["kind"]>(["PAY", "PAY_MORE"]);

// Một phần chưa đọc được thì chỉ phần đó báo, các phần khác vẫn dùng bình thường.
function SectionFailed({ name, onRetry }: { name: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--public-border)] bg-[var(--public-surface)] px-4 py-3 text-sm">
      <p>Chưa tải được {name}.</p>
      <button type="button" onClick={onRetry} className="public-button-secondary min-h-11 rounded-lg px-4 font-semibold">Thử lại</button>
    </div>
  );
}

// Tổng quan trả lời ba câu: lịch tới là khi nào, còn việc gì phải làm, lần khám gần nhất ra sao. Phần không có gì thì ẩn.
export default function PatientPortalPage() {
  const router = useRouter();
  const { user, logout } = usePatientAuth();
  const query = usePortalOverview();
  const unread = useUnreadNotificationCount(true).data ?? 0;

  if (query.isLoading) return <PatientPageLoading label="Đang tải tổng quan..." />;
  if (query.isError || !query.data) {
    return <PatientPageError message={query.error instanceof Error ? query.error.message : "Vui lòng thử lại."} onRetry={() => query.refetch()} />;
  }

  const { upcoming: upcomingPart, todos, lastVisit } = query.data;
  const [upcoming, ...laterUpcoming] = upcomingPart?.items ?? [];
  const retry = () => void query.refetch();

  const handleLogout = async () => {
    await logout();
    router.replace("/tai-khoan/dang-nhap");
  };

  return (
    <div className="space-y-7">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[var(--public-muted)]">Xin chào</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{user?.fullName ?? "\u00a0"}</h1>
        </div>
        <Link href="/dat-lich" className="public-button-primary hidden min-h-11 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold sm:inline-flex">
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Đặt lịch mới
        </Link>
      </header>

      <section aria-labelledby="upcoming-heading">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="upcoming-heading" className="text-sm font-semibold text-[var(--public-muted)]">Lịch khám tiếp theo</h2>
          {upcomingPart && upcomingPart.total > upcomingPart.items.length ? <Link href="/tai-khoan/lich-hen" className="text-sm font-semibold text-[var(--public-primary)] underline underline-offset-4">Xem cả {upcomingPart.total} lịch</Link> : null}
        </div>
        {!upcomingPart ? (
          <SectionFailed name="lịch khám" onRetry={retry} />
        ) : upcoming ? (
          <div className="rounded-xl border-2 border-[var(--public-primary)] bg-[var(--public-surface)] p-4 sm:p-5">
            <div className="flex items-start gap-4">
              <DateBlock date={upcoming.appointmentDate} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 font-bold"><PersonName item={upcoming} /></p>
                  <StatusChip item={upcoming} />
                </div>
                <p className="mt-1 text-lg font-bold tabular-nums">{timeRange(upcoming)}, {formatShortDate(upcoming.appointmentDate)}</p>
                <p className="font-medium">{doctorLine(upcoming)}</p>
                <p className="text-sm text-[var(--public-muted)]">{upcoming.department.name}{upcoming.package ? ` · ${upcoming.package.name}` : ""} · Mã {upcoming.bookingCode}</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
              {appointmentNeedsCode(upcoming.status, isOverdueAppointment(upcoming)) ? <VisitCodeButton visit={upcoming} counter="reception" /> : null}
              <Link href={`/tai-khoan/lich-hen/${upcoming.id}`} className="public-button-secondary inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold">
                Xem chi tiết
              </Link>
            </div>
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

      {!todos || todos.length ? (
        <section aria-labelledby="todo-heading">
          <h2 id="todo-heading" className={HEADING}>Cần làm</h2>
          {!todos ? (
            <SectionFailed name="việc cần làm" onRetry={retry} />
          ) : (
            <ul className={LIST}>
              {todos.map((todo) => {
                const { icon: Icon, one, all } = TARGETS[todo.target.kind];
                const pay = NEEDS_PAYMENT.has(todo.kind);
                return (
                  <li key={todo.kind}>
                    <Link href={todo.target.id ? `${one}${todo.target.id}` : all} className={ROW}>
                      <Icon className={`h-5 w-5 shrink-0 ${pay ? "text-[var(--public-warning)]" : "text-[var(--public-primary)]"}`} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{todo.title}</span>
                        <span className="block text-xs text-[var(--public-muted)]">{todo.detail}</span>
                      </span>
                      {todo.amount ? <span className={`shrink-0 text-sm font-bold tabular-nums ${pay ? "text-[var(--public-warning)]" : "text-[var(--public-primary)]"}`}>{formatMoney(todo.amount)}</span> : null}
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {!lastVisit || lastVisit.appointment ? (
        <section aria-labelledby="last-visit-heading">
          <h2 id="last-visit-heading" className={HEADING}>Lần khám gần nhất</h2>
          {!lastVisit?.appointment ? (
            <SectionFailed name="lần khám gần nhất" onRetry={retry} />
          ) : (
            <ul className={LIST}>
              <li>
                <Link href={`/tai-khoan/lich-hen/${lastVisit.appointment.id}`} className={ROW}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold"><PersonName item={lastVisit.appointment} /></span>
                    <span className="block text-xs text-[var(--public-muted)]">{formatShortDate(lastVisit.appointment.appointmentDate)} · {doctorLine(lastVisit.appointment)} · {lastVisit.appointment.department.name}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                </Link>
              </li>
              {lastVisit.related?.links.filter((link) => link.kind !== "appointment").map((link) => (
                <li key={link.kind}>
                  <Link href={visitLinkHref(link, lastVisit.appointment!.id)} className={ROW}>
                    <span className="min-w-0 flex-1 text-sm font-medium">{link.label}</span>
                    <span className="text-right text-xs text-[var(--public-muted)]">{link.note}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--public-muted)]" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <nav aria-label="Các mục trong tài khoản" className="lg:hidden">
        <ul className="grid grid-cols-3 gap-2">
          {PORTAL_GROUPS.flatMap((group) => group.items).map((item) => {
            const Icon = item.icon;
            const count = item.showUnread ? unread : 0;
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

      <button type="button" onClick={handleLogout} className="lg:hidden flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-[var(--public-border)] text-sm font-semibold text-[var(--public-danger)] hover:bg-[var(--public-danger-soft)]">
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Đăng xuất
      </button>
    </div>
  );
}
