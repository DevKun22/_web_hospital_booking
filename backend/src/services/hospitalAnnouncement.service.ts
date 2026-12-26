import { randomUUID } from "node:crypto";
import { signalWork } from "../utils/workSignal.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
const UPCOMING_APPOINTMENT_STATUSES = [
  "PENDING_CONFIRM",
  "CONFIRMED",
  "CHECKED_IN",
] as const;

type HospitalAnnouncementAudience =
  | "ALL_PATIENTS"
  | "UPCOMING_APPOINTMENTS"
  | "DEPARTMENT_APPOINTMENTS"
  | "ALL_STAFF"
  | "ROLE_DOCTOR"
  | "ROLE_PHARMACIST"
  | "ROLE_RECEPTION"
  | "ONE_USER";

const STAFF_AUDIENCE_ROLES: Partial<
  Record<HospitalAnnouncementAudience, Role[]>
> = {
  ALL_STAFF: ["ADMIN", "STAFF", "DOCTOR", "PHARMACIST"],
  ROLE_DOCTOR: ["DOCTOR"],
  ROLE_PHARMACIST: ["PHARMACIST"],
  ROLE_RECEPTION: ["STAFF"],
};
const isStaffAudience = (audience: HospitalAnnouncementAudience) =>
  audience === "ONE_USER" || audience in STAFF_AUDIENCE_ROLES;


type CreateHospitalAnnouncementInput = {
  /** Mã của bản soạn: bấm gửi lại cùng mã thì không gửi trùng. */
  campaignId?: string;
  createdById: string;
  title: string;
  body: string;
  scheduledAt?: Date;
  expiresAt?: Date;
  audience: HospitalAnnouncementAudience;
  departmentId?: string | null;
  userId?: string | null;
};

const startOfToday = (value = new Date()) =>
  new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );

const readAudiencePayload = (payload: Prisma.JsonValue) => {
  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return { audience: "ALL_PATIENTS" as HospitalAnnouncementAudience };
  }
  const rawAudience = payload.audience;
  const audience: HospitalAnnouncementAudience =
    rawAudience === "UPCOMING_APPOINTMENTS" ||
    rawAudience === "DEPARTMENT_APPOINTMENTS" ||
    rawAudience === "ALL_STAFF" ||
    rawAudience === "ROLE_DOCTOR" ||
    rawAudience === "ROLE_PHARMACIST" ||
    rawAudience === "ROLE_RECEPTION" ||
    rawAudience === "ONE_USER"
      ? rawAudience
      : "ALL_PATIENTS";
  return {
    audience,
    departmentId:
      typeof payload.departmentId === "string" ? payload.departmentId : null,
    departmentName:
      typeof payload.departmentName === "string" ? payload.departmentName : null,
  };
};

type CampaignRow = {
  campaignId: string;
  recipientCount: number;
  createdById: string | null;
  title: string;
  body: string;
  scheduledAt: Date;
  publishedAt: Date | null;
  cancelledAt: Date | null;
  expiresAt: Date | null;
  payload: Prisma.JsonValue;
  createdAt: Date;
};

/** Ai nhận thông báo, viết thành điều kiện trên bảng "User" u. */
const recipientCondition = (input: CreateHospitalAnnouncementInput, now: Date) => {
  if (input.audience === "ONE_USER") return Prisma.sql`u."id" = ${input.userId ?? ""} AND u."role" <> 'PATIENT'`;
  const roles = STAFF_AUDIENCE_ROLES[input.audience];
  if (roles) return Prisma.sql`u."role"::text IN (${Prisma.join(roles)})`;
  if (input.audience === "ALL_PATIENTS") return Prisma.sql`u."role" = 'PATIENT'`;
  const inDepartment =
    input.audience === "DEPARTMENT_APPOINTMENTS" ? Prisma.sql`AND a."departmentId" = ${input.departmentId}` : Prisma.empty;
  return Prisma.sql`u."role" = 'PATIENT' AND EXISTS (
    SELECT 1 FROM "Appointment" a
    WHERE a."patientId" = u."id" AND a."appointmentDate" >= ${startOfToday(now)}::timestamp
      AND a."status"::text IN (${Prisma.join([...UPCOMING_APPOINTMENT_STATUSES])}) ${inDepartment})`;
};

class HospitalAnnouncementService {
  async create(input: CreateHospitalAnnouncementInput) {
    const now = new Date();
    const scheduledAt = input.scheduledAt ?? now;
    if (input.expiresAt && input.expiresAt <= scheduledAt) {
      throw new AppError(
        "Thời gian hết hạn phải sau thời gian gửi",
        400,
        "INVALID_ANNOUNCEMENT_EXPIRY",
      );
    }

    let department: { id: string; name: string } | null = null;
    if (input.audience === "DEPARTMENT_APPOINTMENTS") {
      department = await prisma.department.findFirst({
        where: { id: input.departmentId ?? "", isActive: true },
        select: { id: true, name: true },
      });
      if (!department) {
        throw new AppError(
          "Không tìm thấy chuyên khoa đang hoạt động",
          404,
          "ANNOUNCEMENT_DEPARTMENT_NOT_FOUND",
        );
      }
    }

    const campaignId = input.campaignId ?? randomUUID();
    const title = input.title.trim();
    const body = input.body.trim();
    const publishedAt = scheduledAt <= now ? now : null;
    const payload = JSON.stringify({
      campaignId,
      audience: input.audience,
      ...(department ? { departmentId: department.id, departmentName: department.name } : {}),
    });

    // Ghi thẳng trong cơ sở dữ liệu bằng một lệnh cho cả nhóm, không chuyển danh sách người nhận qua lại, nên thời gian
    // gần như không tăng theo số người. `dedupeKey` chặn mỗi người nhận hai lần cùng một chiến dịch.
    await prisma.$transaction(async (tx) => {
      // Hai lần bấm gửi cùng một bản soạn phải xếp hàng, lần sau thấy kết quả của lần trước.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${campaignId}, 0))::text`;
      const sent = await tx.notification.findFirst({
        where: { campaignId },
        select: { title: true, body: true, createdById: true },
      });
      if (sent) {
        if (sent.title === title && sent.body === body && sent.createdById === input.createdById) return;
        throw new AppError("Thông báo này đã được gửi với nội dung khác. Vui lòng soạn thông báo mới.", 409, "ANNOUNCEMENT_ALREADY_SENT");
      }

      const recipients = await tx.$executeRaw`
        INSERT INTO "Notification"
          ("id", "userId", "type", "title", "body", "payload", "campaignId", "createdById", "dedupeKey",
           "scheduledAt", "publishedAt", "expiresAt", "createdAt", "updatedAt")
        SELECT gen_random_uuid()::text, u."id", 'SYSTEM_ANNOUNCEMENT', ${title}, ${body}, ${payload}::jsonb,
          ${campaignId}, ${input.createdById}, 'announcement:' || ${campaignId} || ':' || u."id",
          ${scheduledAt}::timestamp, ${publishedAt}::timestamp, ${input.expiresAt ?? null}::timestamp,
          ${now}::timestamp, ${now}::timestamp
        FROM "User" u
        WHERE u."isActive" AND ${recipientCondition(input, now)}`;
      if (recipients === 0) {
        throw new AppError(
          isStaffAudience(input.audience)
            ? "Chưa có nhân sự đang hoạt động để nhận thông báo"
            : "Chưa có người khám đang hoạt động để nhận thông báo",
          409,
          "NO_ANNOUNCEMENT_RECIPIENTS",
        );
      }
      await tx.$executeRaw`
        INSERT INTO "NotificationDelivery" ("id", "notificationId", "sessionId", "createdAt", "updatedAt")
        SELECT gen_random_uuid()::text, n."id", a."id", ${now}::timestamp, ${now}::timestamp
        FROM "Notification" n
        JOIN "AuthSession" a ON a."userId" = n."userId"
        WHERE n."campaignId" = ${campaignId} AND a."kind" = 'PATIENT' AND a."revokedAt" IS NULL
          AND a."expiresAt" > ${now}::timestamp AND a."pushToken" IS NOT NULL AND a."pushDisabledAt" IS NULL`;
    });

    signalWork("notifications");

    const [recipientCount, deliveryCount, stored] = await Promise.all([
      prisma.notification.count({ where: { campaignId } }),
      prisma.notificationDelivery.count({ where: { notification: { campaignId } } }),
      prisma.notification.findFirstOrThrow({ where: { campaignId }, select: { scheduledAt: true, publishedAt: true, expiresAt: true } }),
    ]);
    return { campaignId, title, body, audience: input.audience, department, recipientCount, deliveryCount, ...stored };
  }

  /** Lịch sử chiến dịch. Gom số liệu ngay trong cơ sở dữ liệu, không tải thông báo của từng người về máy chủ. */
  async listRecent(limit = 20) {
    const campaigns = await prisma.$queryRaw<CampaignRow[]>`
      WITH recent AS (
        SELECT "campaignId", count(*)::int AS "recipientCount", max("createdAt") AS "lastCreatedAt"
        FROM "Notification"
        WHERE "type" = 'SYSTEM_ANNOUNCEMENT' AND "campaignId" IS NOT NULL
        GROUP BY "campaignId"
        ORDER BY max("createdAt") DESC
        LIMIT ${Math.max(1, Math.min(limit, 50))}
      )
      SELECT r."campaignId", r."recipientCount", n."createdById", n."title", n."body", n."scheduledAt", n."publishedAt",
        n."cancelledAt", n."expiresAt", n."payload", n."createdAt"
      FROM recent r
      CROSS JOIN LATERAL (SELECT * FROM "Notification" x WHERE x."campaignId" = r."campaignId" LIMIT 1) n
      ORDER BY r."lastCreatedAt" DESC`;
    if (campaigns.length === 0) return [];

    const [deliveries, creators] = await Promise.all([
      prisma.$queryRaw<{ campaignId: string; status: string; total: number }[]>`
        SELECT n."campaignId", d."status"::text AS "status", count(*)::int AS "total"
        FROM "NotificationDelivery" d JOIN "Notification" n ON n."id" = d."notificationId"
        WHERE n."campaignId" IN (${Prisma.join(campaigns.map((item) => item.campaignId))})
        GROUP BY 1, 2`,
      prisma.user.findMany({
        where: { id: { in: [...new Set(campaigns.flatMap((item) => (item.createdById ? [item.createdById] : [])))] } },
        select: { id: true, fullName: true },
      }),
    ]);
    const creatorById = new Map(creators.map((item) => [item.id, item]));

    return campaigns.map((item) => ({
      ...item,
      ...readAudiencePayload(item.payload),
      deliverySummary: Object.fromEntries(
        deliveries.filter((row) => row.campaignId === item.campaignId).map((row) => [row.status, row.total]),
      ),
      createdBy: item.createdById ? (creatorById.get(item.createdById) ?? null) : null,
    }));
  }

  async cancelScheduled(campaignId: string) {
    const now = new Date();
    const campaign = await prisma.notification.findFirst({
      where: { campaignId, type: "SYSTEM_ANNOUNCEMENT" },
      select: { publishedAt: true, cancelledAt: true },
    });
    if (!campaign) {
      throw new AppError(
        "Không tìm thấy chiến dịch thông báo",
        404,
        "ANNOUNCEMENT_NOT_FOUND",
      );
    }
    if (campaign.publishedAt) {
      throw new AppError(
        "Thông báo đã phát hành nên không thể hủy",
        409,
        "ANNOUNCEMENT_ALREADY_PUBLISHED",
      );
    }
    if (campaign.cancelledAt) return { campaignId, cancelledAt: campaign.cancelledAt };

    await prisma.$transaction([
      prisma.notification.updateMany({
        where: { campaignId, publishedAt: null, cancelledAt: null },
        data: { cancelledAt: now },
      }),
      prisma.notificationDelivery.updateMany({
        where: { notification: { campaignId }, status: "PENDING" },
        data: { status: "CANCELLED", nextAttemptAt: null },
      }),
    ]);
    return { campaignId, cancelledAt: now };
  }

}

export default new HospitalAnnouncementService();
