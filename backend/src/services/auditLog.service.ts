import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";

// Nhật ký truy cập và thao tác nhạy cảm. Nhật ký của riêng một lịch hẹn nằm cùng bảng nhưng ghi qua
// appointmentLog.service (targetType = APPOINTMENT); nhật ký bảo mật này chỉ quản trị đọc.
// Không ghi nội dung y tế: chỉ ai, làm gì, trên đối tượng nào, từ đâu.
export const AUDIT_ACTIONS = [
  "USER_CREATED",
  "USER_UPDATED",
  "USER_STATUS_CHANGED",
  "USER_PASSWORD_RESET",
  "PASSWORD_CHANGED",
  "PASSWORD_RESET_BY_EMAIL",
  "RBAC_MATRIX_UPDATED",
  "RBAC_MATRIX_RESET",
  "SYSTEM_CONFIGURATION_UPDATED",
  "SYSTEM_CONFIGURATION_RESET",
  "MEDICAL_RECORD_VIEWED",
  "PRESCRIPTION_VIEWED",
  "INVOICE_ADJUSTED",
  "INVOICE_REFUNDED",
  "INVOICE_REFUND_UNVERIFIED",
  "INVOICE_REFUND_PROCESSING",
  "INVOICE_REFUND_RELEASED",
  "SURPLUS_PAYMENT_REFUNDED",
  "DATA_EXPORTED",
  "DATA_IMPORTED",
  "SCHEDULE_SLOT_LOCKED",
  "SCHEDULE_SLOT_UNLOCKED",
  "SCHEDULE_UPDATED",
  "PATIENT_ACCOUNT_DELETED",
  "ARTICLE_CONTENT_EDITED",
  "FAQ_APPROVED",
  "FAQ_RESTORED",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

type AuditActor = { userId: string; role: string };

type AuditInput = {
  actor: AuditActor | null | undefined;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  ipAddress?: string;
  meta?: Prisma.InputJsonObject;
};

class AuditLogService {
  // Ghi một dòng nhật ký. Truyền `client` (transaction) để ghi cùng thao tác gốc.
  async record(input: AuditInput, client: Prisma.TransactionClient = prisma) {
    const actorName = input.actor
      ? (
          await client.user.findUnique({
            where: { id: input.actor.userId },
            select: { fullName: true },
          })
        )?.fullName
      : undefined;

    return client.auditLog.create({
      data: {
        actorId: input.actor?.userId,
        actorName,
        actorRole: input.actor?.role,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        ipAddress: input.ipAddress,
        meta: input.meta,
      },
    });
  }

  async list(query: {
    page?: number;
    limit?: number;
    action?: string;
    actorId?: string;
    from?: Date;
    to?: Date;
  }) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 30, 1), 100);
    const where: Prisma.AuditLogWhereInput = {
      action: query.action || undefined,
      actorId: query.actorId || undefined,
      createdAt:
        query.from || query.to ? { gte: query.from, lte: query.to } : undefined,
    };

    const [items, total] = await prisma.$transaction([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}

export default new AuditLogService();
