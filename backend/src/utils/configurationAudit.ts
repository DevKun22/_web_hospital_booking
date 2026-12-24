import type { Request } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import type AuditLogService from "../services/auditLog.service.js";
import { getClientIp } from "./clientIp.js";

export type AuditContext = Pick<Parameters<typeof AuditLogService.record>[0], "actor" | "ipAddress">;

export const auditContext = (req: Request): AuditContext => ({ actor: req.user, ipAddress: getClientIp(req) });

type ConfigurationValue = number | string | boolean;

/** Các tham số thật sự đổi giá trị, kèm nhãn và giá trị cũ, mới để người đọc nhật ký hiểu ngay. */
export const configurationChanges = <K extends string>(
  fields: Record<K, { label: string; unit?: string }>,
  before: Record<K, ConfigurationValue>,
  after: Record<K, ConfigurationValue>,
): Prisma.InputJsonObject[] =>
  (Object.keys(fields) as K[])
    .filter((key) => before[key] !== after[key])
    .map((key) => ({ key, label: fields[key].label, unit: fields[key].unit ?? "", from: before[key], to: after[key] }));
