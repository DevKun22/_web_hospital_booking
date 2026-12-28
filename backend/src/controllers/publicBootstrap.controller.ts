import type { Request, Response } from "express";
import AppReleaseService from "../services/appRelease.service.js";
import PublicBootstrapService, {
  type PublicBootstrapView,
} from "../services/publicBootstrap.service.js";

const resolveView = (value: unknown): PublicBootstrapView => {
  if (value === "featured" || value === "catalog") return value;
  return "full";
};

/** Bản app Android mới nhất; data là null khi chưa biết. */
export const getAppVersionHandler = async (_req: Request, res: Response) =>
  res.json({ success: true, data: await AppReleaseService.latest() });

export const getPublicBootstrapHandler = async (
  req: Request,
  res: Response,
) => {
  const data = await PublicBootstrapService.get(resolveView(req.query.view));

  res.setHeader(
    "Cache-Control",
    "public, max-age=60, stale-while-revalidate=240",
  );
  return res.json({ success: true, data });
};
