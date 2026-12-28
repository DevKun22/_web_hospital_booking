import type { Request, Response } from "express";
import DashboardStatisticsService from "../services/dashboardStatistics.service.js";
import OperationsOverviewService from "../services/operationsOverview.service.js";
import { getWorkCounts } from "../services/workCount.service.js";
import { AppError } from "../utils/appError.js";
import type { Role } from "../../generated/prisma/enums.js";
import { parseExportRange } from "../utils/csvExport.js";
import { getVietnamNowParts } from "../utils/time.js";
import { parseStringQuery } from "../shared/http/requestParsers.js";


const getActor = (req: Request) => {
  if (!req.user?.userId || !req.user.role) {
    throw new AppError("Chưa đăng nhập", 401);
  }

  return { userId: req.user.userId, role: req.user.role as Role };
};

export const getWorkCountsHandler = async (req: Request, res: Response) =>
  res.json({ success: true, data: await getWorkCounts(getActor(req)) });

export const getDoctorWorkspaceHandler = async (
  req: Request,
  res: Response,
) => {
  const date = parseStringQuery(req.query.date) ?? getVietnamNowParts().date;
  const data = await DashboardStatisticsService.getDoctorWorkspace(
    date,
    getActor(req),
  );

  return res.json({ success: true, data });
};

export const getOperationsOverviewHandler = async (req: Request, res: Response) => {
  const { fromText, toText } = parseExportRange(req.query);
  return res.json({ success: true, data: await OperationsOverviewService.overview({ from: fromText, to: toText }) });
};
