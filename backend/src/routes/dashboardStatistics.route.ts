import { Router } from "express";
import {
  getOperationsOverviewHandler,
  getDoctorWorkspaceHandler,
  getWorkCountsHandler,
} from "../controllers/dashboardStatistics.controller.js";
import { exportRevenueHandler } from "../controllers/dataExport.controller.js";
import { authDashboard, requirePermission } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(authDashboard);
router.get(
  "/doctor-workspace",
  requirePermission("stats.doctor"),
  getDoctorWorkspaceHandler,
);
router.get("/work-counts", requirePermission("appointment.view", "invoice.view"), getWorkCountsHandler);
router.use(requirePermission("stats.view"));

router.get("/overview", getOperationsOverviewHandler);
router.get("/revenue/export", exportRevenueHandler);

export default router;
