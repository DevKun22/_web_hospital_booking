import { auditContext } from "../utils/configurationAudit.js";
import type { Request, Response } from "express";
import PublicFAQService from "../services/faq.service.js";
import PublicBootstrapService from "../services/publicBootstrap.service.js";
import { getRequiredPathParam, parseBooleanQuery, parseStringQuery } from "../shared/http/requestParsers.js";



export const listPublicFAQsHandler = async (
  req: Request,
  res: Response,
) => {
  const items = await PublicFAQService.listPublic({
    category:
      parseStringQuery(req.query.category),
  });

  return res.json({ success: true, data: { items } });
};

export const listDashboardFAQsHandler = async (
  req: Request,
  res: Response,
) => {
  const items = await PublicFAQService.listDashboard({
    category:
      parseStringQuery(req.query.category),
    isActive: parseBooleanQuery(req.query.isActive),
  });

  return res.json({ success: true, data: { items } });
};

export const getDashboardFAQHandler = async (
  req: Request,
  res: Response,
) => {
  const faq = await PublicFAQService.getById(getRequiredPathParam(req.params.id));

  return res.json({ success: true, data: faq });
};

const send = (res: Response, message: string, data: unknown, status = 200) => {
  PublicBootstrapService.invalidate();
  return res.status(status).json({ success: true, message, data });
};

export const createDashboardFAQHandler = async (req: Request, res: Response) =>
  send(res, "Đã gửi câu hỏi đáp chờ duyệt", await PublicFAQService.create(req.body, auditContext(req)), 201);

export const updateDashboardFAQHandler = async (req: Request, res: Response) =>
  send(res, "Đã lưu câu hỏi đáp", await PublicFAQService.update(getRequiredPathParam(req.params.id), req.body, auditContext(req)));

export const deleteDashboardFAQHandler = async (req: Request, res: Response) => {
  await PublicFAQService.deleteDraft(getRequiredPathParam(req.params.id));
  return send(res, "Đã bỏ bản nháp", null);
};

export const listFAQsForDoctorHandler = async (_req: Request, res: Response) =>
  res.json({ success: true, data: { items: await PublicFAQService.listForDoctor() } });

export const approveDashboardFAQHandler = async (req: Request, res: Response) =>
  send(res, "Đã duyệt, web và Kun dùng bản mới", await PublicFAQService.approve(getRequiredPathParam(req.params.id), req.body.submittedAt, auditContext(req)));

export const returnDashboardFAQHandler = async (req: Request, res: Response) =>
  send(res, "Đã trả lại người soạn", await PublicFAQService.returnForEdit(getRequiredPathParam(req.params.id), req.body.submittedAt, req.body.reason, auditContext(req)));

export const listDashboardFAQVersionsHandler = async (req: Request, res: Response) =>
  res.json({ success: true, data: await PublicFAQService.versions(getRequiredPathParam(req.params.id)) });

export const restoreDashboardFAQHandler = async (req: Request, res: Response) =>
  send(res, "Đã dùng lại bản cũ", await PublicFAQService.restore(getRequiredPathParam(req.params.id), req.body.versionId, auditContext(req)));
