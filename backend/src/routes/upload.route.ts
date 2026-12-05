import { Router } from "express";
import {
  cleanupUnusedMediaAssetsHandler,
  deleteUnusedMediaAssetHandler,
  listMediaAssetsHandler,
  uploadImagesHandler,
  uploadMedicalFileHandler,
} from "../controllers/upload.controller.js";
import { authDashboard, requirePermission } from "../middlewares/auth.middleware.js";
import type { NextFunction, Request, Response } from "express";
import { uploadImages, uploadMedicalFile } from "../middlewares/upload.middleware.js";
import {
  limitMedicalFileUpload,
  limitPublicImageUpload,
} from "../middlewares/resourceConcurrency.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { cleanupUnusedMediaAssetsSchema } from "../validations/mediaAsset.validation.js";

const router = Router();

const forceUploadFolder =
  (folder: string) => (req: Request, _res: Response, next: NextFunction) => {
    req.body = { ...req.body, folder };
    next();
  };

router.get(
  "/images",
  authDashboard,
  requirePermission("content.manage"),
  listMediaAssetsHandler,
);

router.post(
  "/images",
  authDashboard,
  requirePermission("content.manage"),
  limitPublicImageUpload,
  uploadImages,
  uploadImagesHandler,
);

// Ảnh của bài viết: người soạn bài (kể cả bác sĩ, vốn không có quyền quản lý nội dung) tải được, luôn vào thư mục bài viết.
router.post(
  "/article-images",
  authDashboard,
  requirePermission("article.write"),
  limitPublicImageUpload,
  uploadImages,
  forceUploadFolder("articles"),
  uploadImagesHandler,
);

// Tệp kết quả khám (PDF hoặc ảnh): chỉ bác sĩ có quyền ghi bệnh án, không dùng quyền nội dung.
router.post(
  "/medical-files",
  authDashboard,
  requirePermission("record.edit"),
  limitMedicalFileUpload,
  uploadMedicalFile,
  uploadMedicalFileHandler,
);

router.post(
  "/images/cleanup-unused",
  authDashboard,
  requirePermission("content.delete"),
  validate(cleanupUnusedMediaAssetsSchema),
  cleanupUnusedMediaAssetsHandler,
);

router.delete(
  "/images/:id",
  authDashboard,
  requirePermission("content.delete"),
  deleteUnusedMediaAssetHandler,
);

export default router;
