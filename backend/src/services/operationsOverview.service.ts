import { Prisma } from "../../generated/prisma/client.js";
import type { PaymentMethod } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { addDays, monthlyOrPreviousRange, type DayRange } from "../utils/periodRange.js";
import { getVietnamNowParts } from "../utils/time.js";
import InvoiceMedicineService from "./invoiceMedicine.service.js";

// Số liệu trang Tổng quan. Tiền tính theo ngày nhận và ngày trả lại (giờ Việt Nam), không theo ngày lập hóa đơn;
// lịch tính theo ngày khám. Lịch chưa tới lượt và lịch đã dời không nằm trong tỷ lệ nào.

const CANCELLED = Prisma.sql`('CANCELLED_BY_PATIENT', 'CANCELLED_BY_DOCTOR', 'CANCELLED_BY_ADMIN')`;
const vietnamDay = (column: Prisma.Sql) => Prisma.sql`(${column} + INTERVAL '7 hours')::date`;

/** Mỗi lần tiền vào (+) hoặc trả lại (−). Khoản trả thừa không phải doanh thu nên không có ở đây. */
const moneySql = Prisma.sql`
  SELECT ${vietnamDay(Prisma.sql`"paidAt"`)} AS day, "paymentMethod"::text AS method, "finalAmount" AS collected, 0 AS refunded
  FROM "Invoice" WHERE "status" IN ('PAID', 'REFUNDED') AND "paidAt" IS NOT NULL
  UNION ALL
  SELECT ${vietnamDay(Prisma.sql`"paidAt"`)}, "paymentMethod"::text, "amount", 0
  FROM "InvoiceSupplement" WHERE "status" = 'PAID' AND "paidAt" IS NOT NULL
  UNION ALL
  SELECT ${vietnamDay(Prisma.sql`"refundedAt"`)}, NULL, 0, "finalAmount"
  FROM "Invoice" WHERE "status" = 'REFUNDED' AND "refundedAt" IS NOT NULL
  UNION ALL
  SELECT ${vietnamDay(Prisma.sql`l."refundedAt"`)}, NULL, 0, l."amount"
  FROM "InvoiceItem" l JOIN "Invoice" i ON i."id" = l."invoiceId" AND i."status" = 'PAID' WHERE l."refundedAt" IS NOT NULL
  UNION ALL
  SELECT ${vietnamDay(Prisma.sql`l."refundedAt"`)}, NULL, 0, l."amount"
  FROM "InvoiceSupplementItem" l JOIN "InvoiceSupplement" s ON s."id" = l."supplementId" AND s."status" = 'PAID' WHERE l."refundedAt" IS NOT NULL`;

type MoneyDay = { day: string; method: PaymentMethod | null; collected: number; refunded: number };
type VisitDay = { day: string; departmentId: string; completed: number; cancelled: number; noShow: number };

const moneyByDay = (from: string, to: string) =>
  prisma.$queryRaw<MoneyDay[]>(Prisma.sql`
    SELECT to_char(day, 'YYYY-MM-DD') AS day, method, SUM(collected)::float8 AS collected, SUM(refunded)::float8 AS refunded
    FROM (${moneySql}) m WHERE day BETWEEN ${from}::date AND ${to}::date GROUP BY 1, 2`);

const within = <T extends { day: string }>(rows: T[], range: DayRange) => rows.filter((row) => row.day >= range.from && row.day <= range.to);
const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);
const daysOf = ({ from, to }: DayRange) => {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
};

/** Tiền đang nợ người khám: đúng các nhóm của danh sách "Chờ hoàn tiền". */
const refundPendingAmount = async () => {
  const ids = await InvoiceMedicineService.invoiceIdsAwaitingRefund();
  if (!ids.length) return 0;
  const [lines, requested, surplus] = await Promise.all([
    InvoiceMedicineService.refundableMedicineLines(prisma, ids),
    prisma.invoice.aggregate({ where: { id: { in: ids }, status: "PAID", refundRequestId: { not: null } }, _sum: { finalAmount: true } }),
    prisma.paymentTransaction.aggregate({ where: { invoiceId: { in: ids }, surplusReason: { not: null }, refundedAt: null }, _sum: { amount: true } }),
  ]);
  return sum(lines, (line) => line.amount) + (requested._sum.finalAmount ?? 0) + (surplus._sum.amount ?? 0);
};

class OperationsOverviewService {
  /** Doanh thu theo ngày; tệp CSV và biểu đồ dùng chung nên luôn khớp nhau. */
  async revenue(range: DayRange) {
    const rows = await moneyByDay(range.from, range.to);
    const totals = (items: MoneyDay[]) => {
      const collected = sum(items, (row) => row.collected);
      const refunded = sum(items, (row) => row.refunded);
      return { collected, refunded, net: collected - refunded };
    };
    return { daily: daysOf(range).map((date) => ({ date, ...totals(rows.filter((row) => row.day === date)) })), total: totals(rows) };
  }

  async overview(range: DayRange) {
    const previous = monthlyOrPreviousRange(range);
    const today = getVietnamNowParts().date;
    // Đọc cả hai kỳ trong một lượt rồi tách theo ngày.
    const [money, visits, people, slots, departments, todayRow, unpaid, refundPending] = await Promise.all([
      moneyByDay(previous.from, range.to),
      prisma.$queryRaw<VisitDay[]>(Prisma.sql`
        SELECT to_char("appointmentDate", 'YYYY-MM-DD') AS day, "departmentId",
          COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS completed,
          COUNT(*) FILTER (WHERE "status" IN ${CANCELLED})::int AS cancelled,
          COUNT(*) FILTER (WHERE "status" = 'NO_SHOW')::int AS "noShow"
        FROM "Appointment" WHERE "appointmentDate" >= ${previous.from}::date AND "appointmentDate" < ${range.to}::date + 1
        GROUP BY 1, 2`),
      // Người mới: lần khám xong đầu tiên rơi vào kỳ này. Người thân tính riêng với chủ tài khoản.
      prisma.$queryRaw<{ total: number; fresh: number }[]>(Prisma.sql`
        SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE first_visit >= ${range.from}::date)::int AS fresh
        FROM (SELECT MIN("appointmentDate") AS first_visit,
                BOOL_OR("appointmentDate" >= ${range.from}::date) AS seen
              FROM "Appointment" WHERE "status" = 'COMPLETED' AND "appointmentDate" < ${range.to}::date + 1
              GROUP BY "patientId", "dependentProfileId") p WHERE seen`),
      prisma.$queryRaw<{ booked: number; open: number }[]>(Prisma.sql`
        SELECT COUNT(*) FILTER (WHERE "status" = 'BOOKED')::int AS booked, COUNT(*) FILTER (WHERE "status" = 'AVAILABLE')::int AS open
        FROM "DoctorTimeSlot" WHERE "date" >= ${range.from}::date AND "date" < ${range.to}::date + 1`),
      prisma.department.findMany({ select: { id: true, name: true } }),
      prisma.$queryRaw<{ total: number; completed: number }[]>(Prisma.sql`
        SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE "status" = 'COMPLETED')::int AS completed
        FROM "Appointment" WHERE "appointmentDate" >= ${today}::date AND "appointmentDate" < ${today}::date + 1`),
      prisma.$queryRaw<{ amount: number }[]>(Prisma.sql`
        SELECT ((SELECT COALESCE(SUM("finalAmount"), 0) FROM "Invoice" WHERE "status" = 'UNPAID')
          + (SELECT COALESCE(SUM(s."amount"), 0) FROM "InvoiceSupplement" s JOIN "Invoice" i ON i."id" = s."invoiceId" AND i."status" = 'PAID' WHERE s."status" = 'UNPAID'))::float8 AS amount`),
      refundPendingAmount(),
    ]);

    const summary = (period: DayRange) => {
      const paid = within(money, period);
      const seen = within(visits, period);
      return {
        collected: sum(paid, (row) => row.collected),
        refunded: sum(paid, (row) => row.refunded),
        completed: sum(seen, (row) => row.completed),
        cancelled: sum(seen, (row) => row.cancelled),
        noShow: sum(seen, (row) => row.noShow),
      };
    };
    const currentMoney = within(money, range);
    const currentVisits = within(visits, range);
    const missedOf = (rows: VisitDay[]) => sum(rows, (row) => row.cancelled + row.noShow);

    const methods = new Map<PaymentMethod, number>();
    for (const row of currentMoney) if (row.method && row.collected) methods.set(row.method, (methods.get(row.method) ?? 0) + row.collected);

    return {
      range,
      previousRange: previous,
      // Việc đang chờ tính mọi ngày; số lượng lấy ở /work-counts, đây chỉ thêm số tiền và lịch hôm nay.
      waiting: { unpaidAmount: unpaid[0].amount, refundAmount: refundPending, today: todayRow[0] },
      current: { ...summary(range), people: people[0].total, newPeople: people[0].fresh, slotsBooked: slots[0].booked, slotsOpen: slots[0].open },
      previous: summary(previous),
      daily: daysOf(range).map((date) => {
        const seen = currentVisits.filter((row) => row.day === date);
        return { date, completed: sum(seen, (row) => row.completed), cancelled: sum(seen, (row) => row.cancelled), noShow: sum(seen, (row) => row.noShow), collected: sum(currentMoney.filter((row) => row.day === date), (row) => row.collected) };
      }),
      departments: departments
        .map(({ id, name }) => {
          const seen = currentVisits.filter((row) => row.departmentId === id);
          return { id, name, completed: sum(seen, (row) => row.completed), missed: missedOf(seen) };
        })
        .filter((item) => item.completed + item.missed > 0)
        .sort((a, b) => b.completed - a.completed),
      payments: [...methods].map(([method, amount]) => ({ method, amount })).sort((a, b) => b.amount - a.amount),
    };
  }
}

export default new OperationsOverviewService();
