import { isProductionLike } from "../config/environment.js";
import { Request, Response, NextFunction } from "express";
import { getSafeRequestPath } from "../observability/requestPerformance.js";
import { logger } from "../observability/logger.js";
import { AppError } from "../utils/appError.js";

const SYSTEM_ERROR = "Hệ thống đang gặp lỗi. Vui lòng thử lại sau.";

// Chỉ câu do hệ thống tự viết (AppError) mới tới người dùng. Lỗi của thư viện, như thân yêu cầu hỏng hay quá lớn, có câu tiếng Anh.
const publicMessage = (err: Error, statusCode: number) => {
  if (statusCode >= 500 && isProductionLike()) return SYSTEM_ERROR;
  if (err instanceof AppError || statusCode >= 500) return err.message || SYSTEM_ERROR;
  if (statusCode === 413) return "Nội dung gửi lên quá lớn.";
  return "Yêu cầu gửi lên không đúng định dạng.";
};

export const errorMiddleware = (
  err: Error & { statusCode?: number; code?: string; retryAfterSeconds?: number; attemptsLeft?: number },
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const statusCode = err.statusCode || 500;
  const code =
    (err.statusCode ? err.code : undefined) ||
    (statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_FAILED");
  const message = publicMessage(err, statusCode);

  const logMessage = `[HTTP_ERROR] requestId=${req.requestId} method=${req.method} path=${getSafeRequestPath(req.originalUrl)} status=${statusCode} code=${code} message=${err.message}`;
  if (statusCode >= 500) logger.error(logMessage, err.stack || "");
  else logger.warn(logMessage);

  // Trình duyệt chéo nguồn không đọc được header Retry-After (không được khai báo ở CORS), nên đưa cả vào thân phản hồi để giao diện
  // đếm ngược thay vì bảo người dùng "thử lại sau ít phút".
  const retryAfter = err.retryAfterSeconds ?? Number(res.getHeader("Retry-After"));

  res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSeconds: retryAfter } : {}),
    ...(typeof err.attemptsLeft === "number" ? { attemptsLeft: err.attemptsLeft } : {}),
    requestId: req.requestId,
    errors: [],
  });
};
