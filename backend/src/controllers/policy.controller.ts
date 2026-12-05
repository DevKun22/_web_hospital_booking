import type { Request, Response } from "express";
import PolicyService, { POLICY_LIMITS } from "../services/policy.service.js";
import SlotPlannerService from "../services/slotPlanner.service.js";
import { logger } from "../observability/logger.js";

// Đổi số ngày mở đặt thì sinh ngay khung giờ cho khoảng mới, không đợi vòng bảo trì; lỗi chỉ ghi nhật ký vì vòng sau sẽ làm lại.
const refreshSlotWindow = () => {
  void SlotPlannerService.generateRollingWindow({ force: true }).catch((error) => logger.error("[POLICY] cannot refresh slot window:", error));
};

const resetAndRefresh = async () => {
  const policy = await PolicyService.reset();
  refreshSlotWindow();
  return policy;
};

export const getPolicyHandler = async (
  _req: Request,
  res: Response,
) => {
  return res.json({
    success: true,
    data: { policy: await PolicyService.get(), limits: POLICY_LIMITS },
  });
};

export const updatePolicyHandler = async (
  req: Request,
  res: Response,
) => {
  const policy = await PolicyService.update(req.body);
  refreshSlotWindow();
  return res.json({
    success: true,
    message: "Đã cập nhật chính sách",
    data: { policy, limits: POLICY_LIMITS },
  });
};

export const resetPolicyHandler = async (
  _req: Request,
  res: Response,
) => {
  return res.json({
    success: true,
    message: "Đã khôi phục chính sách mặc định",
    data: { policy: await resetAndRefresh(), limits: POLICY_LIMITS },
  });
};
