"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DsButton, DsEmptyState, DsNotice, DsPageHeader, DsPanel } from "@/components/ds";
import { ExportCsvButton } from "@/components/dashboard/export-csv-button";
import { VietnamDateInput } from "@/components/ui/vietnam-date-input";
import { useAuth } from "@/lib/auth";
import { useOperationsOverview } from "@/lib/dashboard-overview-query";
import { formatVietnamDate, getVietnamDateInput } from "@/lib/date";
import { formatCurrency } from "@/lib/format";
import {
  changePercent,
  completionRate,
  departmentRows,
  formatDecimal,
  formatRate,
  formatShortMoney,
  lastDays,
  noShowRate,
  slotRate,
  thisMonth,
  type DayRange,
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

const formatNumber = (value: number) => new Intl.NumberFormat("vi-VN").format(value);
const shortDay = (date: string) => formatVietnamDate(date).slice(0, 5);
const rangeLabel = ({ from, to }: DayRange) => (from === to ? formatVietnamDate(from) : `${shortDay(from)} đến ${formatVietnamDate(to)}`);

const axisTick = { fill: "var(--ds-muted)", fontSize: 12 };
const tooltipStyle = { background: "var(--ds-surface)", border: "1px solid var(--ds-line)", borderRadius: 8, color: "var(--ds-ink)", fontSize: 12 };

const Pending = ({ width = 72 }: { width?: number }) => <span className="ds-skel" style={{ display: "inline-block", width, height: "0.7em" }} aria-hidden="true" />;

/** Mũi tên chỉ hướng, màu chỉ tốt hay xấu: vắng mặt tăng là xấu, tiền thu tăng là tốt. */
function Change({ value, unit, upIsGood = true }: { value: number | null; unit: "%" | " điểm"; upIsGood?: boolean }) {
  if (value === null) return <small>Kỳ trước chưa có số liệu</small>;
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return <small>Bằng kỳ trước</small>;
  const up = rounded > 0;
  return (
    <small>
      <b className={up === upIsGood ? "is-good" : "is-bad"}>
        <span aria-hidden="true">{up ? "▲" : "▼"} </span>
        <span className="sr-only">{up ? "Tăng " : "Giảm "}</span>
        {formatDecimal(Math.abs(rounded))}
        {unit}
      </b>{" "}
      so với kỳ trước
    </small>
  );
}

const pointsBetween = (current: number | null, previous: number | null) => (current === null || previous === null ? null : current - previous);

function Metric({ label, hint, value, change, note }: { label: string; hint: string; value: ReactNode; change: ReactNode; note: ReactNode }) {
  return (
    <div className="ds-kpi">
      <dt title={hint}>{label}</dt>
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
        label="Đã thu"
        hint="Tiền nhận trong kỳ, tính theo ngày trả tiền"
        value={now ? <span title={formatCurrency(now.collected)}>{formatShortMoney(now.collected)}</span> : <Pending />}
        change={now && before ? <Change value={changePercent(now.collected, before.collected)} unit="%" /> : pending}
        note={now ? `Còn ${formatShortMoney(now.collected - now.refunded)} sau khi hoàn` : <Pending width={130} />}
      />
      <Metric
        label="Lượt khám xong"
        hint="Lịch có ngày khám trong kỳ và đã khám xong"
        value={now ? formatNumber(now.completed) : <Pending />}
        change={now && before ? <Change value={changePercent(now.completed, before.completed)} unit="%" /> : pending}
        note={now ? `${formatNumber(now.people)} người, ${formatNumber(now.newPeople)} người khám lần đầu` : <Pending width={130} />}
      />
      <Metric
        label="Tỷ lệ khám xong"
        hint="Khám xong chia cho tổng khám xong, hủy và vắng; không tính lịch chưa tới lượt"
        value={now ? formatRate(completionRate(now)) : <Pending />}
        change={now && before ? <Change value={pointsBetween(completionRate(now), completionRate(before))} unit=" điểm" /> : pending}
        note={now ? `${formatNumber(now.cancelled)} lượt hủy` : <Pending width={90} />}
      />
      <Metric
        label="Tỷ lệ vắng mặt"
        hint="Vắng chia cho tổng khám xong và vắng"
        value={now ? formatRate(noShowRate(now)) : <Pending />}
        change={now && before ? <Change value={pointsBetween(noShowRate(now), noShowRate(before))} unit=" điểm" upIsGood={false} /> : pending}
        note={now ? `${formatNumber(now.noShow)} lượt không đến` : <Pending width={90} />}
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
          <Link key={tile.id} href={tile.href} className={`ds-attn${tile.warn && tile.count ? " is-warn" : ""}`}>
            <span className="ds-attn__label">{tile.label}</span>
            <strong className="ds-attn__value ds-num">{tile.count === undefined ? <Pending width={36} /> : formatNumber(tile.count)}</strong>
            <span className="ds-attn__note">{tile.count ? tile.note : null}</span>
            <ChevronRight aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

type DailyView = "visits" | "money";

function Daily({ data }: { data: OperationsOverviewData | null }) {
  const [view, setView] = useState<DailyView>("visits");
  const rows = (data?.daily ?? []).map((item) => ({ ...item, label: shortDay(item.date) }));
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

const PRESETS: { id: string; label: string; range: (today: string) => DayRange }[] = [
  { id: "7", label: "7 ngày", range: (today) => lastDays(today, 7) },
  { id: "30", label: "30 ngày", range: (today) => lastDays(today, 30) },
  { id: "month", label: "Tháng này", range: thisMonth },
];

export function OperationsOverview() {
  const [preset, setPreset] = useState("month");
  const [range, setRange] = useState(() => thisMonth(getVietnamDateInput()));
  const [draft, setDraft] = useState(range);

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
            <div className="ds-seg" role="group" aria-label="Chọn khoảng thời gian">
              {PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={preset === item.id}
                  onClick={() => {
                    const next = item.range(getVietnamDateInput());
                    setPreset(item.id);
                    setRange(next);
                    setDraft(next);
                  }}
                >
                  {item.label}
                </button>
              ))}
              <button type="button" aria-pressed={preset === "custom"} onClick={() => setPreset("custom")}>
                <CalendarDays aria-hidden="true" />
                Chọn ngày
              </button>
            </div>
            <DsButton onClick={() => void query.refetch()} disabled={query.isFetching} aria-label="Làm mới số liệu">
              <RefreshCw aria-hidden="true" />
            </DsButton>
          </div>
        }
      />

      <div className="ds-overview">
        {preset === "custom" ? (
          <form
            className="ds-toolbar ds-period"
            aria-label="Chọn ngày"
            onSubmit={(event) => {
              event.preventDefault();
              setRange(draft);
            }}
          >
            <label className="ds-period__field">
              <span>Từ</span>
              <VietnamDateInput value={draft.from} onChange={(from) => setDraft((value) => ({ ...value, from }))} ariaLabel="Từ ngày" className="ds-input" />
            </label>
            <label className="ds-period__field">
              <span>Đến</span>
              <VietnamDateInput value={draft.to} onChange={(to) => setDraft((value) => ({ ...value, to }))} ariaLabel="Đến ngày" className="ds-input" />
            </label>
            <DsButton type="submit" variant="primary" disabled={!draft.from || !draft.to || draft.from > draft.to}>Áp dụng</DsButton>
          </form>
        ) : null}
        {error ? <DsNotice tone="bad">{error}</DsNotice> : null}
        <Waiting data={data} />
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
