import { Router } from "express";
import {
  createDashboardFAQHandler,
  deleteDashboardFAQHandler,
  getDashboardFAQHandler,
  listDashboardFAQsHandler,
  listPublicFAQsHandler,
  updateDashboardFAQHandler,
  approveDashboardFAQHandler,
  listDashboardFAQVersionsHandler,
  listFAQsForDoctorHandler,
  restoreDashboardFAQHandler,
  returnDashboardFAQHandler,
} from "../controllers/publicFAQ.controller.js";
import { authDashboard, requirePermission } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createPublicFAQSchema,
  updatePublicFAQSchema, approveFAQSchema, restoreFAQSchema, returnFAQSchema } from "../validations/siteConfig.validation.js";

export const publicFAQRouter = Router();
publicFAQRouter.get("/", listPublicFAQsHandler);

export const dashboardFAQRouter = Router();
dashboardFAQRouter.use(authDashboard);
dashboardFAQRouter.get(
  "/",
  requirePermission("content.manage"),
  listDashboardFAQsHandler,
);
// Bác sĩ đọc và duyệt câu chuyên môn; đứng trước "/:id" để không bị hiểu là mã câu hỏi.
dashboardFAQRouter.get("/for-doctor", requirePermission("article.review"), listFAQsForDoctorHandler);
dashboardFAQRouter.get(
  "/:id",
  requirePermission("content.manage"),
  getDashboardFAQHandler,
);
dashboardFAQRouter.post(
  "/",
  requirePermission("content.manage"),
  validate(createPublicFAQSchema),
  createDashboardFAQHandler,
);
dashboardFAQRouter.patch(
  "/:id",
  requirePermission("content.manage"),
  validate(updatePublicFAQSchema),
  updateDashboardFAQHandler,
);
dashboardFAQRouter.delete(
  "/:id",
  requirePermission("content.manage"),
  deleteDashboardFAQHandler,
);
// Ai duyệt được câu nào (bác sĩ với câu chuyên môn, quản trị với câu khác) do FAQService quyết định theo nội dung.
dashboardFAQRouter.post("/:id/approve", requirePermission("article.publish", "article.review"), validate(approveFAQSchema), approveDashboardFAQHandler);
dashboardFAQRouter.post("/:id/return", requirePermission("article.publish", "article.review"), validate(returnFAQSchema), returnDashboardFAQHandler);
dashboardFAQRouter.get("/:id/versions", requirePermission("content.manage"), listDashboardFAQVersionsHandler);
dashboardFAQRouter.post("/:id/restore", requirePermission("article.publish"), validate(restoreFAQSchema), restoreDashboardFAQHandler);
