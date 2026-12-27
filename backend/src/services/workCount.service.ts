import { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { loadViewerPermissions } from "./dataVisibility.js";
import { invoicesAwaitingRefundSql } from "./invoiceMedicine.service.js";

type WorkCounts = Partial<
  Record<"pendingConfirm" | "confirmed" | "checkedIn" | "inProgress" | "pendingInvoice" | "unpaid" | "paid" | "refundPending", number>
>;

/**
 * Số việc đang chờ cho menu trái và các ô lọc. Mọi con số lấy bằng MỘT truy vấn vì web hỏi lại mỗi 30 giây ở mọi trang quản trị;
 * chỉ trả số mà vai trò được xem. Cách đếm phải khớp bộ lọc của danh sách lịch hẹn và danh sách hóa đơn.
 */
export const getWorkCounts = async (actor: { userId: string; role: Role }): Promise<WorkCounts> => {
  const permissions = await loadViewerPermissions(actor.role);
  const seeAppointments = permissions.has("appointment.view");
  const seeInvoices = permissions.has("invoice.view");
  // Chờ xác nhận, chờ tiếp nhận là việc của quầy; bác sĩ đếm người đã đến.
  const frontDesk = seeAppointments && permissions.has("appointment.front_desk");
  const ownOnly =
    actor.role === "DOCTOR" ? Prisma.sql`AND a."doctorId" IN (SELECT d."id" FROM "DoctorProfile" d WHERE d."userId" = ${actor.userId})` : Prisma.empty;
  const appointments = (condition: Prisma.Sql) => Prisma.sql`(SELECT COUNT(*)::int FROM "Appointment" a WHERE ${condition} ${ownOnly})`;

  const columns = [
    frontDesk && Prisma.sql`${appointments(Prisma.sql`a."status" = 'PENDING_CONFIRM'`)} AS "pendingConfirm"`,
    frontDesk && Prisma.sql`${appointments(Prisma.sql`a."status" = 'CONFIRMED'`)} AS "confirmed"`,
    seeAppointments && !frontDesk && Prisma.sql`${appointments(Prisma.sql`a."status" = 'CHECKED_IN'`)} AS "checkedIn"`,
    seeAppointments && Prisma.sql`${appointments(Prisma.sql`a."status" = 'IN_PROGRESS'`)} AS "inProgress"`,
    seeAppointments &&
      seeInvoices &&
      Prisma.sql`${appointments(Prisma.sql`a."status" = 'COMPLETED' AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."appointmentId" = a."id")`)} AS "pendingInvoice"`,
    seeInvoices &&
      Prisma.sql`(SELECT COUNT(*)::int FROM "Invoice" i WHERE i."status" = 'UNPAID') + (SELECT COUNT(DISTINCT i."id")::int FROM "InvoiceSupplement" s JOIN "Invoice" i ON i."id" = s."invoiceId" AND i."status" = 'PAID' WHERE s."status" = 'UNPAID') AS "unpaid"`,
    seeInvoices && Prisma.sql`(SELECT COUNT(*)::int FROM "Invoice" i WHERE i."status" = 'PAID') AS "paid"`,
    seeInvoices && Prisma.sql`(SELECT COUNT(*)::int FROM (${invoicesAwaitingRefundSql}) r) AS "refundPending"`,
  ].filter((column): column is Prisma.Sql => Boolean(column));
  if (!columns.length) return {};

  const [counts] = await prisma.$queryRaw<WorkCounts[]>(Prisma.sql`SELECT ${Prisma.join(columns)}`);
  return counts;
};
