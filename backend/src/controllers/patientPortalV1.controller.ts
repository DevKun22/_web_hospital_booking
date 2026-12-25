import type { Request, Response } from "express";
import { isFirebaseAdminConfigured } from "../config/firebaseAdmin.js";
import type { AppointmentStatus, InvoiceStatus } from "../../generated/prisma/enums.js";
import PrescriptionService from "../services/prescription.service.js";
import PatientPortalService from "../services/patientPortal.service.js";
import { patientOverviewOf } from "../services/patientOverview.service.js";
import NotificationService from "../services/notification.service.js";
import { logger } from "../observability/logger.js";
import SecureMedicalFileService, { sendMedicalFile } from "../services/secureMedicalFile.service.js";
import { AppError } from "../utils/appError.js";
import { parsePagination } from "../utils/pagination.js";
import PaymentService from "../services/payment.service.js";
import { getOtpCapabilities } from "../config/otpChannels.js";
import PatientAccountDeletionService from "../services/patientAccountDeletion.service.js";
import { getClientIp } from "../utils/clientIp.js";
import BookingWindowService from "../services/bookingWindow.service.js";

const appointmentStatuses = new Set<AppointmentStatus>([
  "PENDING_OTP", "PENDING_CONFIRM", "CONFIRMED", "CHECKED_IN",
  "IN_PROGRESS", "COMPLETED", "RESCHEDULED", "CANCELLED_BY_PATIENT",
  "CANCELLED_BY_DOCTOR", "CANCELLED_BY_ADMIN", "NO_SHOW",
]);
const invoiceStatuses = new Set<InvoiceStatus>([
  "UNPAID", "PAID", "CANCELLED", "REFUNDED",
]);

const requirePatientId = (req: Request) => {
  if (!req.patient?.userId) throw new AppError("Vui lòng đăng nhập", 401);
  return req.patient.userId;
};

const param = (req: Request, name: string) => {
  const raw = req.params[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) throw new AppError(`Thiếu ${name}`, 400);
  return value;
};

const optionalEnumQuery = <T extends string>(
  value: unknown,
  allowed: Set<T>,
  field: string,
) => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !allowed.has(value as T)) {
    throw new AppError(`${field} không hợp lệ`, 400, "VALIDATION_ERROR");
  }
  return value as T;
};

export const getPatientProfileHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.getProfile(requirePatientId(req)) });
};

export const updatePatientProfileHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.updateProfile(requirePatientId(req), req.body) });
};

export const getPatientOverviewHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await patientOverviewOf(requirePatientId(req)) });
};

export const listPatientAppointmentsHandler = async (req: Request, res: Response) => {
  const pagination = parsePagination(req.query);
  const result = await PatientPortalService.listAppointments(requirePatientId(req), {
    ...pagination,
    status: optionalEnumQuery(req.query.status, appointmentStatuses, "status"),
  });
  return res.json({ success: true, data: result.items, meta: result.meta });
};

export const reschedulePatientAppointmentHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.rescheduleAppointment(requirePatientId(req), param(req, "id"), req.body) });
};

export const getPatientAppointmentHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.getAppointment(requirePatientId(req), param(req, "id")) });
};

export const cancelPatientAppointmentHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.cancelAppointment(requirePatientId(req), param(req, "id"), req.body.reason) });
};

export const listPatientMedicalRecordsHandler = async (req: Request, res: Response) => {
  const result = await PatientPortalService.listMedicalRecords(requirePatientId(req), parsePagination(req.query));
  return res.json({ success: true, data: result.items, meta: result.meta });
};

export const getPatientMedicalRecordHandler = async (req: Request, res: Response) => {
  const patientId = requirePatientId(req);
  const record = await PatientPortalService.getMedicalRecord(patientId, param(req, "id"));
  // Đã mở kết quả thì không nhắc "có kết quả mới" nữa; không ghi được thì vẫn trả hồ sơ.
  await NotificationService.markEntityRead(patientId, "MEDICAL_RECORD", record.id).catch((error) => logger.error("[PATIENT_RECORD] mark notification read failed:", error));
  return res.json({ success: true, data: record });
};

export const downloadPatientMedicalFileHandler = async (req: Request, res: Response) => {
  const source = await PatientPortalService.getMedicalFileSource(
    requirePatientId(req),
    param(req, "id"),
    req.params.labResultId ? param(req, "labResultId") : undefined,
  );
  const file = await SecureMedicalFileService.fetch(source.url);
  return sendMedicalFile(res, file, source.fileName);
};

export const listPatientPrescriptionsHandler = async (req: Request, res: Response) => {
  const result = await PatientPortalService.listPrescriptions(requirePatientId(req), parsePagination(req.query));
  return res.json({ success: true, data: result.items, meta: result.meta });
};

export const getPatientPrescriptionHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.getPrescription(requirePatientId(req), param(req, "id")) });
};

export const listPatientInvoicesHandler = async (req: Request, res: Response) => {
  const pagination = parsePagination(req.query);
  const result = await PatientPortalService.listInvoices(requirePatientId(req), {
    ...pagination,
    status: optionalEnumQuery(req.query.status, invoiceStatuses, "status"),
  });
  return res.json({ success: true, data: result.items, meta: result.meta });
};

export const getPatientInvoiceHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, data: await PatientPortalService.getInvoice(requirePatientId(req), param(req, "id")) });
};

export const declinePatientSupplementHandler = async (req: Request, res: Response) => {
  const patientId = requirePatientId(req);
  const invoiceId = param(req, "invoiceId");
  await PrescriptionService.declineSupplement(patientId, invoiceId, param(req, "supplementId"));
  return res.json({ success: true, data: await PatientPortalService.getInvoice(patientId, invoiceId) });
};

export const bookingWindowHandler = async (_req: Request, res: Response) => {
  return res.json({ success: true, data: await BookingWindowService.describe() });
};

export const patientCapabilitiesHandler = (_req: Request, res: Response) => {
  const pushDeliveryEnabled = isFirebaseAdminConfigured();
  const paymentProviders = PaymentService.getCapabilities().providers;
  return res.json({
    success: true,
    data: {
      apiVersion: "v1",
      payment: {
        enabled: paymentProviders.length > 0,
        reason:
          paymentProviders.length > 0
            ? null
            : "PAYMENT_PROVIDER_NOT_CONFIGURED",
        supportedProviders: paymentProviders.map((item) => item.provider),
      },
      otp: getOtpCapabilities(),
      notifications: {
        inAppInbox: true,
        pushDelivery: pushDeliveryEnabled,
      },
      pushNotifications: { enabled: pushDeliveryEnabled },
    },
  });
};

export const requestPatientAccountDeletionHandler = async (req: Request, res: Response) => {
  const data = await PatientAccountDeletionService.requestOtp(requirePatientId(req), { ipAddress: getClientIp(req) });
  return res.json({ success: true, data });
};

export const confirmPatientAccountDeletionHandler = async (req: Request, res: Response) => {
  const data = await PatientAccountDeletionService.confirm(requirePatientId(req), req.body, { ipAddress: getClientIp(req) });
  return res.json({ success: true, data });
};
