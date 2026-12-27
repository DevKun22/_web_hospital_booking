import type { Request, Response } from "express";
import BannerService from "../services/banner.service.js";
import PublicBootstrapService from "../services/publicBootstrap.service.js";
import { getRequiredPathParam } from "../shared/http/requestParsers.js";

export const listDashboardBannersHandler = async (_req: Request, res: Response) =>
  res.json({ success: true, data: await BannerService.listDashboard() });

export const reorderDashboardBannersHandler = async (req: Request, res: Response) => {
  await BannerService.reorder(req.body.ids);
  PublicBootstrapService.invalidate();

  return res.json({ success: true, message: "Đã đổi thứ tự banner" });
};

export const createDashboardBannerHandler = async (
  req: Request,
  res: Response,
) => {
  const banner = await BannerService.create(req.body);
  PublicBootstrapService.invalidate();

  return res.status(201).json({
    success: true,
    message: "Tạo banner thành công",
    data: banner,
  });
};

export const updateDashboardBannerHandler = async (
  req: Request,
  res: Response,
) => {
  const banner = await BannerService.update(
    getRequiredPathParam(req.params.id),
    req.body,
  );
  PublicBootstrapService.invalidate();

  return res.json({
    success: true,
    message: "Cập nhật banner thành công",
    data: banner,
  });
};

export const deleteDashboardBannerHandler = async (
  req: Request,
  res: Response,
) => {
  const banner = await BannerService.delete(getRequiredPathParam(req.params.id));
  PublicBootstrapService.invalidate();

  return res.json({
    success: true,
    message: "Xóa banner thành công",
    data: banner,
  });
};
