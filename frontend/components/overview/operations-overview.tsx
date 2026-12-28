"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight, ClipboardCheck, RefreshCw, Stethoscope, TriangleAlert, UserX, Wallet, type LucideIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DsButton, DsEmptyState, DsNotice, DsPageHeader, DsPanel } from "@/components/ds";
import { ExportCsvButton } from "@/components/dashboard/export-csv-button";
import { PeriodPicker } from "@/components/overview/period-picker";
import { RollingNumber } from "@/components/overview/rolling-number";
import { useAuth } from "@/lib/auth";
import { useOperationsOverview } from "@/lib/dashboard-overview-query";
import { formatVietnamDate, getVietnamDateInput } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import {
  changePercent,
  completionRate,
  departmentRows,
  FLAT_PERCENT,
  FLAT_POINTS,
  formatDecimal,
  formatRate,
  formatShortMoney,
  noShowRate,
  slotRate,
  thisMonth,
  trendOf,
  unusualDays,
  type DayRange,
  type Trend,
} from "@/lib/operations-overview";
import type { OperationsOverviewData, PaymentMethod } from "@/lib/types";
import { useWorkCounts } from "@/lib/use-work-counts";

// Tổng quan vận hành cho quản trị và nhân viên: việc đang chờ (mọi ngày), bốn chỉ số của kỳ so với kỳ trước,
// biểu đồ theo ngày, chuyên khoa và cách trả tiền. Mỗi con số chỉ xuất hiện một lần.

// Màu và tên đi theo từng cách trả tiền, không theo thứ hạng.
const PAYMENTS: Record<PaymentMethod, { label: string; color: string }> = {
  VNPAY: { label: "VNPay", color: "var(--ds-chart-1)" },
  CASH: { label: "Tiền mặt", color: "var(--ds-chart-2)" },
  BANK_TRANSFER: { label: "Chuyển khoản", color: "var(--ds-chart-3)" },
  CARD: { label: "Thẻ", color: "var(--ds-chart-4)" },
  OTHER: { label: "Khác", color: "var(--ds-muted)" },
};

const formatNumber = (value: number) => new Intl.NumberFormat("vi-VN").format(Math.round(value));
const shortDay = (date: string) => formatVietnamDate(date).slice(0, 5);
const rangeLabel = ({ from, to }: DayRange) => (from === to ? formatVietnamDate(from) : `${shortDay(from)} đến ${formatVietnamDate(to)}`);

const axisTick = { fill: "var(--ds-muted)", fontSize: 12 };
const tooltipStyle = { background: "var(--ds-surface)", border: "1px solid var(--ds-line)", borderRadius: 8, color: "var(--ds-ink)", fontSize: 12 };

const Pending = ({ width = 72 }: { width?: number }) => <span className="ds-skel" style={{ display: "inline-block", width, height: "0.7em" }} aria-hidden="true" />;

/** Mức thay đổi kèm chữ tốt hay xấu và số của kỳ trước, để đọc được mà không cần đoán màu. */
function Change({ trend, unit, before }: { trend: Trend | null; unit: "%" | " điểm"; before: string }) {
  if (!trend) return <small>Kỳ trước chưa có số liệu</small>;
  const Arrow = trend.delta > 0 ? ArrowUp : ArrowDown;
  return (
    <span className="ds-trend">
      <b data-tone={trend.tone}>
        {trend.delta !== 0 ? (
          <>
            <Arrow aria-hidden="true" />
            <span className="sr-only">{trend.delta > 0 ? "Tăng " : "Giảm "}</span>
            {formatDecimal(Math.abs(trend.delta))}
            {unit} ·{" "}
          </>
        ) : null}
        {trend.label}
      </b>
      <small>Kỳ trước {before}</small>
    </span>
  );
}

const pointsBetween = (current: number | null, previous: number | null) => (current === null || previous === null ? null : current - previous);

function Metric({ icon: Icon, tone, label, hint, value, change, note }: { icon: LucideIcon; tone: "good" | "accent" | "teal" | "warn"; label: string; hint: string; value: ReactNode; change: ReactNode; note: ReactNode }) {
  return (
    <div className="ds-kpi" data-tone={tone}>
      <dt title={hint}>
        {label}
        <Icon aria-hidden="true" />
      </dt>
      <dd className="ds-num">{value}</dd>
      <dd className="ds-kpi__more">
        {change}
        <small>{note}</small>
      </dd>
    </div>
  );
}

function Metrics({ data }: { data: OperationsOverviewData | null }) {
  const now = data?.current;
  const before = data?.previous;
  const pending = <small><Pending width={110} /></small>;
  return (
    <dl className="ds-kpis" aria-label="Chỉ số trong kỳ">
      <Metric
        icon={Wallet}
        tone="good"
        label="Đã thu"
        hint="Tiền nhận trong kỳ, tính theo ngày trả tiền"
        value={now ? <span title={formatCurrency(now.collected)}><RollingNumber value={now.collected} format={formatShortMoney} /></span> : <Pending />}
        change={now && before ? <Change trend={trendOf(changePercent(now.collected, before.collected), FLAT_PERCENT)} unit="%" before={formatShortMoney(before.collected)} /> : pending}
        note={now ? `Còn ${formatShortMoney(now.collected - now.refunded)} sau khi hoàn` : <Pending width={130} />}
      />
      <Metric
        icon={Stethoscope}
        tone="accent"
        label="Lượt khám xong"
        hint="Lịch có ngày khám trong kỳ và đã khám xong"
        value={now ? <RollingNumber value={now.completed} format={formatNumber} /> : <Pending />}
        change={now && before ? <Change trend={trendOf(changePercent(now.completed, before.completed), FLAT_PERCENT)} unit="%" before={formatNumber(before.completed)} /> : pending}
        note={now ? `${formatNumber(now.people)} người, ${formatNumber(now.newPeople)} người khám lần đầu` : <Pending width={130} />}
      />
      <Metric
        icon={ClipboardCheck}
        tone="teal"
        label="Tỷ lệ khám xong"
        hint="Khám xong chia cho tổng khám xong, hủy và vắng; không tính lịch chưa tới lượt"
        value={now ? <RollingNumber value={completionRate(now)} format={formatRate} /> : <Pending />}
        change={now && before ? <Change trend={trendOf(pointsBetween(completionRate(now), completionRate(before)), FLAT_POINTS)} unit=" điểm" before={formatRate(completionRate(before))} /> : pending}
        note={now ? `${formatNumber(now.completed)} xong, ${formatNumber(now.cancelled)} hủy, ${formatNumber(now.noShow)} vắng` : <Pending width={90} />}
      />
      <Metric
        icon={UserX}
        tone="warn"
        label="Tỷ lệ vắng mặt"
        hint="Vắng chia cho tổng khám xong và vắng"
        value={now ? <RollingNumber value={noShowRate(now)} format={formatRate} /> : <Pending />}
        change={now && before ? <Change trend={trendOf(pointsBetween(noShowRate(now), noShowRate(before)), FLAT_POINTS, false)} unit=" điểm" before={formatRate(noShowRate(before))} /> : pending}
        note={now && before ? `${formatNumber(now.noShow)} lượt không đến, kỳ trước ${formatNumber(before.noShow)}` : <Pending width={90} />}
      />
    </dl>
  );
}

function Waiting({ data }: { data: OperationsOverviewData | null }) {
  const { user } = useAuth();
  const work = useWorkCounts(user);
  const today = data?.waiting.today;
  const tiles = [
    { id: "confirm", label: "Lịch chờ xác nhận", count: work.pendingConfirm, note: null, href: "/dashboard/appointments?queue=PENDING_CONFIRM", warn: true },
    { id: "unpaid", label: "Hóa đơn chưa thu", count: work.unpaid, note: data && formatShortMoney(data.waiting.unpaidAmount), href: "/dashboard/invoices?queue=UNPAID", warn: true },
    { id: "refund", label: "Chờ hoàn tiền", count: work.refundPending, note: data && formatShortMoney(data.waiting.refundAmount), href: "/dashboard/invoices?queue=REFUND", warn: true },
    { id: "today", label: "Lịch hôm nay", count: today?.total, note: today && `Đã khám ${formatNumber(today.completed)}`, href: `/dashboard/appointments?date=${getVietnamDateInput()}`, warn: false },
  ];
  return (
    <section aria-label="Việc đang chờ, tính mọi ngày">
      <p className="ds-hint" style={{ margin: "0 0 8px" }}>Việc đang chờ, tính mọi ngày</p>
      <div className="ds-waiting">
        {tiles.map((tile) => (
          <Link key={tile.id} href={tile.href} className={`ds-attn${tile.warn && tile.count ? " is-warn" : ""}`} data-tone={tile.warn ? undefined : "info"}>
            <span className="ds-attn__label">{tile.label}</span>
            <strong className="ds-attn__value ds-num">{tile.count === undefined ? <Pending width={36} /> : <RollingNumber value={tile.count} format={formatNumber} />}</strong>
            <span className="ds-attn__note">{tile.count ? tile.note : null}</span>
            <ChevronRight aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Ngày hủy, vắng quá nửa làm lệch số cả kỳ: nói rõ ngày nào và tỷ lệ vắng nếu không tính. */
function UnusualDays({ data }: { data: OperationsOverviewData }) {
  const { days, noShowWithout } = unusualDays(data.daily);
  if (days.length === 0 || noShowWithout === null) return null;
  const [day] = days;
  const one = days.length === 1;
  return (
    <DsNotice tone="warn">
      <TriangleAlert aria-hidden="true" className="ds-unusual__icon" />
      <div>
        {one
          ? `Ngày ${shortDay(day.date)} ${day.completed ? `chỉ có ${formatNumber(day.completed)} lượt khám xong` : "không có lượt khám xong"}: ${formatNumber(day.noShow)} vắng, ${formatNumber(day.cancelled)} hủy.`
          : `${days.length} ngày có quá nửa số lịch bị hủy hoặc vắng.`}{" "}
        Không tính {one ? "ngày này" : "các ngày này"}, tỷ lệ vắng là {formatRate(noShowWithout)}.{" "}
        <span className="ds-unusual__links">
          {days.map((item) => (
            <Link key={item.date} href={`/dashboard/appointments?date=${item.date}`}>
              {one ? "Xem ngày này" : shortDay(item.date)}
            </Link>
          ))}
        </span>
      </div>
    </DsNotice>
  );
}

type DailyView = "visits" | "money";

function Daily({ data }: { data: OperationsOverviewData | null }) {
  const [view, setView] = useState<DailyView>("visits");
  const rows = (data?.daily ?? []).map((item) => ({ ...item, missed: item.cancelled + item.noShow, label: shortDay(item.date) }));
  const empty = view === "visits" ? rows.every((row) => row.completed + row.missed === 0) : rows.every((row) => row.collected === 0);
  return (
    <DsPanel
      title="Theo ngày"
      actions={
        <div className="ds-overview-actions">
          {data && view === "money" ? <ExportCsvButton path="/dashboard/statistics/revenue/export" fallbackName="doanh-thu.csv" params={data.range} ranged={false} label="Xuất CSV" ds /> : null}
          <div className="ds-seg" role="group" aria-label="Chọn số liệu theo ngày">
            <button type="button" aria-pressed={view === "visits"} onClick={() => setView("visits")}>Lượt khám</button>
            <button type="button" aria-pressed={view === "money"} onClick={() => setView("money")}>Đã thu</button>
          </div>
        </div>
      }
    >
      <div className="ds-legend">
        {view === "visits" ? (
          <>
            <span><i style={{ background: "var(--ds-chart-1)" }} />Khám xong</span>
            <span><i style={{ background: "var(--ds-chart-2)" }} />Hủy hoặc vắng</span>
          </>
        ) : (
          <span>Tính theo ngày nhận tiền</span>
        )}
      </div>
      <div style={{ height: 240 }}>
        {!data ? (
          <span className="ds-skel" style={{ height: 240 }} aria-hidden="true" />
        ) : empty ? (
          <DsEmptyState title={view === "visits" ? "Chưa có lượt khám trong kỳ" : "Chưa thu khoản nào trong kỳ"} description="Chọn khoảng thời gian khác để xem." />
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={rows} maxBarSize={24} accessibilityLayer>
              <CartesianGrid stroke="var(--ds-line)" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
              <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} width={view === "visits" ? 32 : 64} tickFormatter={view === "visits" ? formatNumber : (value: number) => (value ? formatShortMoney(value) : "0")} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--ds-sunken)" }} formatter={(value) => (view === "visits" ? formatNumber(Number(value)) : formatCurrency(Number(value)))} />
              {view === "visits" ? <Bar dataKey="completed" name="Khám xong" stackId="visits" fill="var(--ds-chart-1)" isAnimationActive={false} /> : null}
              {view === "visits" ? <Bar dataKey="missed" name="Hủy hoặc vắng" stackId="visits" fill="var(--ds-chart-2)" stroke="var(--ds-surface)" radius={[4, 4, 0, 0]} isAnimationActive={false} /> : null}
              {view === "money" ? <Bar dataKey="collected" name="Đã thu" fill="var(--ds-chart-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} /> : null}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </DsPanel>
  );
}

function Departments({ data }: { data: OperationsOverviewData | null }) {
  const rows = departmentRows(data?.departments ?? []);
  return (
    <DsPanel title="Chuyên khoa">
      {!data ? (
        <span className="ds-skel" style={{ height: 260 }} aria-hidden="true" />
      ) : rows.length === 0 ? (
        <DsEmptyState title="Chưa có lượt khám trong kỳ" description="Chọn khoảng thời gian khác để xem." />
      ) : (
        <table className="ds-bars">
          <caption className="sr-only">Lượt khám xong và tỷ lệ hủy hoặc vắng của từng chuyên khoa</caption>
          <thead>
            <tr><th scope="col">Khoa</th><th scope="col" colSpan={2}>Khám xong</th><th scope="col">Hủy, vắng</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                <td className="ds-bars__track"><span style={{ width: `${row.width}%` }} /></td>
                <td className="ds-num">{formatNumber(row.completed)}</td>
                <td className={`ds-num${row.high ? " is-bad" : ""}`}>{Math.round(row.rate)}%{row.high ? <span className="sr-only"> cao hơn mức chung</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.some((row) => row.high) ? <p className="ds-hint" style={{ margin: "10px 0 0" }}>Chữ đỏ: cao hơn mức chung từ 3 điểm trở lên.</p> : null}
    </DsPanel>
  );
}

function Payments({ data }: { data: OperationsOverviewData | null }) {
  const total = (data?.payments ?? []).reduce((sum, item) => sum + item.amount, 0);
  return (
    <DsPanel title="Cách trả tiền">
      {!data ? (
        <span className="ds-skel" style={{ height: 260 }} aria-hidden="true" />
      ) : total === 0 ? (
        <DsEmptyState title="Chưa thu khoản nào trong kỳ" description="Chọn khoảng thời gian khác để xem." />
      ) : (
        <div className="ds-share">
          <div className="ds-share__ring" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie data={data.payments} dataKey="amount" nameKey="method" innerRadius="62%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="var(--ds-surface)" strokeWidth={2} isAnimationActive={false}>
                  {data.payments.map((item) => <Cell key={item.method} fill={PAYMENTS[item.method].color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul>
            {data.payments.map((item) => (
              <li key={item.method}>
                <i style={{ background: PAYMENTS[item.method].color }} />
                <span>{PAYMENTS[item.method].label}</span>
                <b className="ds-num">{formatRate((item.amount / total) * 100)}</b>
                <small className="ds-num" title={formatCurrency(item.amount)}>{formatShortMoney(item.amount)}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DsPanel>
  );
}

function SlotUse({ data }: { data: OperationsOverviewData | null }) {
  const rate = data ? slotRate(data.current) : null;
  return (
    <DsPanel title="Khung giờ đã dùng">
      <div className="ds-slotuse">
        <div className="ds-slotuse__bar" aria-hidden="true"><span style={{ width: `${rate ?? 0}%` }} /></div>
        {!data ? <Pending width={180} /> : rate === null ? <span>Kỳ này chưa mở khung giờ nào</span> : (
          <span className="ds-num"><b>{formatRate(rate)}</b> · {formatNumber(data.current.slotsBooked)} trên {formatNumber(data.current.slotsBooked + data.current.slotsOpen)} khung</span>
        )}
      </div>
    </DsPanel>
  );
}

export function OperationsOverview() {
  const [range, setRange] = useState(() => thisMonth(getVietnamDateInput()));

  const query = useOperationsOverview(range);
  const data = query.data ?? null;
  const error = query.error instanceof Error ? query.error.message : query.error ? "Không tải được số liệu" : "";

  return (
    <>
      <DsPageHeader
        title="Tổng quan vận hành"
        description={`${rangeLabel(range)}${data ? `, so với ${rangeLabel(data.previousRange)}` : ""}`}
        actions={
          <div className="ds-overview-actions">
            <PeriodPicker value={range} onChange={setRange} />
            <DsButton onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Làm mới số liệu">
              <RefreshCw aria-hidden="true" />
            </DsButton>
          </div>
        }
      />

      <div className="ds-overview">
        {error ? <DsNotice tone="bad">{error}</DsNotice> : null}
        <Waiting data={data} />
        {data ? <UnusualDays data={data} /> : null}
        <Metrics data={data} />
        <Daily data={data} />
        <div className="ds-grid2">
          <Departments data={data} />
          <div className="ds-overview">
            <Payments data={data} />
            <SlotUse data={data} />
          </div>
        </div>
      </div>
    </>
  );
}
