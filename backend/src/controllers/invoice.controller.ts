import type { Request, Response } from "express";
import {
  InvoiceStatus,
  PaymentMethod,
} from "../../generated/prisma/enums.js";
import InvoiceService from "../services/invoice.service.js";
import InvoiceMedicineService from "../services/invoiceMedicine.service.js";
import InvoiceRefundService from "../services/invoiceRefund.service.js";
import { AppError } from "../utils/appError.js";
import { getClientIp } from "../utils/clientIp.js";
import { getRequiredPathParam, parseEnumQuery, parseNumberQuery, parseStringQuery } from "../shared/http/requestParsers.js";



const getActorId = (req: Request) => {
  if (!req.user?.userId) throw new AppError("Chưa đăng nhập", 401);
  return req.user.userId;
};

export const listInvoicesHandler = async (
  req: Request,
  res: Response,
) => {
  const result = await InvoiceService.list({
    status:
      parseEnumQuery(req.query.status, InvoiceStatus, "status"),
    paymentMethod:
      parseEnumQuery(req.query.paymentMethod, PaymentMethod, "paymentMethod"),
    patientId:
      parseStringQuery(req.query.patientId),
    appointmentId:
      parseStringQuery(req.query.appointmentId),
    invoiceCode:
      parseStringQuery(req.query.invoiceCode),
    q: parseStringQuery(req.query.q),
    refundPending: req.query.refundPending === "true",
    barcode:
      parseStringQuery(req.query.barcode),
    phone: parseStringQuery(req.query.phone),
    page: parseNumberQuery(req.query.page),
    limit: parseNumberQuery(req.query.limit),
  });

  return res.json({ success: true, data: result });
};

export const getInvoiceHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceService.getById(getRequiredPathParam(req.params.id));

  return res.json({ success: true, data: invoice });
};

export const createInvoiceForAppointmentHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceService.createForAppointment(
    getRequiredPathParam(req.params.appointmentId, "appointmentId"),
    req.body,
  );

  return res.status(201).json({
    success: true,
    message: "Tạo hóa đơn thành công",
    data: invoice,
  });
};

export const updateInvoiceHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceService.updateFinancials(
    getRequiredPathParam(req.params.id),
    req.body,
    { userId: getActorId(req), role: req.user!.role },
    getClientIp(req),
  );

  return res.json({
    success: true,
    message: "Cập nhật hóa đơn thành công",
    data: invoice,
  });
};

export const paySupplementHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceMedicineService.paySupplement(
    getRequiredPathParam(req.params.id),
    getRequiredPathParam(req.params.supplementId, "supplementId"),
    req.body,
    getActorId(req),
  );

  return res.json({
    success: true,
    message: "Đã thu hóa đơn bổ sung tiền thuốc",
    data: invoice,
  });
};

export const payInvoiceHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceService.pay(
    getRequiredPathParam(req.params.id),
    req.body,
    getActorId(req),
  );

  return res.json({
    success: true,
    message: "Thanh toán hóa đơn thành công",
    data: invoice,
  });
};

export const cancelInvoiceHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceService.cancel(
    getRequiredPathParam(req.params.id),
    getActorId(req),
  );

  return res.json({
    success: true,
    message: "Hủy hóa đơn thành công",
    data: invoice,
  });
};

export const refundInvoiceHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceRefundService.refund(
    getRequiredPathParam(req.params.id),
    req.body,
    getActorId(req),
    { role: req.user!.role, ipAddress: getClientIp(req) },
  );

  return res.json({
    success: true,
    message: "Hoàn tiền hóa đơn thành công",
    data: invoice,
  });
};

export const refundInvoiceViaVnpayHandler = async (
  req: Request,
  res: Response,
) => {
  const invoice = await InvoiceRefundService.refundViaVnpay(
    getRequiredPathParam(req.params.id),
    req.body,
    getActorId(req),
    getClientIp(req),
    req.user!.role,
  );

  return res.json({
    success: true,
    message: invoice.status === "REFUNDED" ? "VNPAY đã hoàn tiền và hóa đơn đã được ghi nhận" : "VNPAY đang xử lý yêu cầu hoàn tiền",
    data: invoice,
  });
};

export const releaseVnpayRefundHandler = async (req: Request, res: Response) => {
  const invoice = await InvoiceRefundService.releaseVnpayRequest(getRequiredPathParam(req.params.id), { userId: req.user!.userId, role: req.user!.role }, getClientIp(req));
  return res.json({ success: true, message: "Đã gỡ yêu cầu hoàn chưa thành công", data: invoice });
};

const surplusTarget = (req: Request) => [getRequiredPathParam(req.params.id), getRequiredPathParam(req.params.paymentId)] as const;
const refundActor = (req: Request) => ({ actorId: getActorId(req), role: req.user!.role, ipAddress: getClientIp(req) });

export const refundSurplusViaVnpayHandler = async (req: Request, res: Response) => {
  const [id, paymentId] = surplusTarget(req);
  await InvoiceRefundService.refundSurplusViaVnpay(id, paymentId, refundActor(req));
  return res.json({ success: true, message: "Đã gửi yêu cầu hoàn khoản trả thừa", data: await InvoiceService.getById(id) });
};

export const recordSurplusRefundHandler = async (req: Request, res: Response) => {
  const [id, paymentId] = surplusTarget(req);
  await InvoiceRefundService.recordSurplusRefund(id, paymentId, req.body, refundActor(req));
  return res.json({ success: true, message: "Đã ghi nhận hoàn khoản trả thừa", data: await InvoiceService.getById(id) });
};

export const releaseSurplusRefundHandler = async (req: Request, res: Response) => {
  const [id, paymentId] = surplusTarget(req);
  await InvoiceRefundService.releaseSurplusRequest(id, paymentId, { userId: req.user!.userId, role: req.user!.role }, getClientIp(req));
  return res.json({ success: true, message: "Đã gỡ yêu cầu hoàn chưa thành công", data: await InvoiceService.getById(id) });
};

// Các dòng tiền thuốc đang chờ hoàn của hóa đơn đã thanh toán.
export const listRefundableMedicineHandler = async (
  req: Request,
  res: Response,
) => {
  const data = await InvoiceMedicineService.listRefundableMedicine(getRequiredPathParam(req.params.id));
  return res.json({ success: true, data });
};

// Bù trừ: hoàn tiền thuốc và thu hóa đơn bổ sung trong một lần.
export const offsetMedicineRefundHandler = async (req: Request, res: Response) => {
  const data = await InvoiceMedicineService.recordMedicineRefund(
    getRequiredPathParam(req.params.id),
    req.body,
    { userId: getActorId(req) as string, role: req.user!.role },
    getClientIp(req),
    { expectedCollect: req.body.expectedCollect },
  );
  return res.json({ success: true, message: "Đã bù trừ tiền thuốc", data });
};

// Ghi nhận đã hoàn tiền thuốc một phần (tiền được hoàn ở cổng thanh toán hoặc tiền mặt).
export const recordMedicineRefundHandler = async (
  req: Request,
  res: Response,
) => {
  const data = await InvoiceMedicineService.recordMedicineRefund(
    getRequiredPathParam(req.params.id),
    req.body,
    { userId: getActorId(req) as string, role: req.user!.role },
    getClientIp(req),
  );
  return res.json({ success: true, message: "Đã ghi nhận hoàn tiền thuốc", data });
};
