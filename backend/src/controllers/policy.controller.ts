import type { Request, Response } from "express";
import HomePageConfigService from "../services/homePageConfig.service.js";
import PolicyService from "../services/policy.service.js";
import { getPolicyDefaults, POLICY_LIMITS, POLICY_RELATIONS } from "../config/configurationPolicy.js";
import SlotPlannerService from "../services/slotPlanner.service.js";
import { logger } from "../observability/logger.js";
import { auditContext } from "../utils/configurationAudit.js";

// Đổi số ngày mở đặt thì sinh ngay khung giờ cho khoảng mới, không đợi vòng bảo trì; lỗi chỉ ghi nhật ký vì vòng sau sẽ làm lại.
const refreshSlotWindow = () => {
  void SlotPlannerService.generateRollingWindow({ force: true }).catch((error) => logger.error("[POLICY] cannot refresh slot window:", error));
};

export const getPublicPresentationPolicyHandler = async (_req: Request, res: Response) => {
  const [{ homeCacheSeconds, bookingCacheSeconds, slotFreshSeconds, slotPollSeconds, bookingWindowCacheSeconds }, listPageSize] =
    await Promise.all([PolicyService.get(), HomePageConfigService.listPageSize()]);
  return res.json({ success: true, data: { homeCacheSeconds, bookingCacheSeconds, slotFreshSeconds, slotPollSeconds, bookingWindowCacheSeconds, listPageSize } });
};

export const getPolicyHandler = async (
  _req: Request,
  res: Response,
) => {
  return res.json({
    success: true,
    data: { policy: await PolicyService.get(), limits: POLICY_LIMITS, relations: POLICY_RELATIONS, defaults: getPolicyDefaults() },
  });
};

export const updatePolicyHandler = async (
  req: Request,
  res: Response,
) => {
  const policy = await PolicyService.update(req.body, auditContext(req));
  if (req.body.bookingOpenDays !== undefined) refreshSlotWindow();
  return res.json({
    success: true,
    message: "Đã cập nhật chính sách",
    data: { policy, limits: POLICY_LIMITS, relations: POLICY_RELATIONS, defaults: getPolicyDefaults() },
  });
};

export const resetPolicyHandler = async (
  req: Request,
  res: Response,
) => {
  const policy = await PolicyService.reset(auditContext(req));
  refreshSlotWindow();
  return res.json({
    success: true,
    message: "Đã khôi phục chính sách mặc định",
    data: { policy, limits: POLICY_LIMITS, relations: POLICY_RELATIONS, defaults: getPolicyDefaults() },
  });
};
