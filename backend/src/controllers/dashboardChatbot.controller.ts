import type { Request, Response } from "express";
import DashboardChatbotService from "../services/dashboardChatbot.service.js";
import ChatbotSettingsService from "../services/chatbot/chatbot.settings.js";
import KnowledgeService from "../services/chatbot/rag/knowledge.service.js";
import { REVIEW_VIEWS } from "../services/chatbotReview.js";
import { auditContext } from "../utils/configurationAudit.js";
import { getRequiredPathParam, parseNumberQuery, parseStringQuery } from "../shared/http/requestParsers.js";

export const getDashboardChatbotKnowledgeHandler = async (_req: Request, res: Response) => {
  return res.json({ success: true, data: await KnowledgeService.stats() });
};

export const syncDashboardChatbotKnowledgeHandler = async (_req: Request, res: Response) => {
  const result = await KnowledgeService.sync();
  return res.json({ success: true, data: { ...result, stats: await KnowledgeService.stats() } });
};

export const getDashboardChatbotSettingsHandler = async (
  _req: Request,
  res: Response,
) => {
  const settings = await ChatbotSettingsService.getRuntimeSettings();

  return res.json({
    success: true,
    data: settings,
  });
};

export const updateDashboardChatbotSettingsHandler = async (
  req: Request,
  res: Response,
) => {
  const settings = await ChatbotSettingsService.updateRuntimeSettings(req.body, auditContext(req));

  return res.json({
    success: true,
    message: "Cập nhật cấu hình chatbot thành công",
    data: settings,
  });
};

export const listDashboardChatbotLogsHandler = async (req: Request, res: Response) => {
  const view = parseStringQuery(req.query.view);
  const result = await DashboardChatbotService.listLogs({
    view: REVIEW_VIEWS.find((item) => item === view),
    search: parseStringQuery(req.query.search),
    page: parseNumberQuery(req.query.page),
    limit: parseNumberQuery(req.query.limit),
  });
  return res.json({ success: true, data: result });
};

export const resolveDashboardChatbotLogHandler = async (req: Request, res: Response) => {
  const result = await DashboardChatbotService.resolveLog(getRequiredPathParam(req.params.id), req.body.resolution);
  return res.json({ success: true, data: result });
};

export const undoDashboardChatbotSettingsHandler = async (req: Request, res: Response) => {
  return res.json({ success: true, message: "Đã khôi phục cấu hình trước", data: await ChatbotSettingsService.undoLastChange(auditContext(req)) });
};

export const getDashboardChatbotSessionHandler = async (
  req: Request,
  res: Response,
) => {
  const session = await DashboardChatbotService.getSessionById(
    getRequiredPathParam(req.params.id),
  );

  return res.json({
    success: true,
    data: session,
  });
};

export const getDashboardChatbotTraceHandler = async (req: Request, res: Response) => {
  const traceId = String(req.params.traceId || "");
  if (!/^[0-9a-f-]{36}$/i.test(traceId)) {
    return res.status(400).json({ success: false, message: "Mã vết không hợp lệ" });
  }
  return res.json({ success: true, data: await DashboardChatbotService.getTrace(traceId) });
};
