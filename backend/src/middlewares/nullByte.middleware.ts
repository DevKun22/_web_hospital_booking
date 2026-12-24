import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError.js";

// PostgreSQL không lưu được ký tự rỗng (U+0000), nên giá trị chứa nó sẽ thành lỗi 500 ở tầng dữ liệu. Chặn một lần ở cửa vào
// cho mọi đường API thay vì kiểm ở từng nơi.
const invalid = () => new AppError("Dữ liệu gửi lên có ký tự không hợp lệ", 400, "INVALID_CHARACTER");

export const rejectNullBytes = (req: Request, _res: Response, next: NextFunction) => {
  next(/%00|\0/.test(req.originalUrl) ? invalid() : undefined);
};

/** Dùng khi đọc JSON: từ chối cả khóa lẫn giá trị có ký tự rỗng. */
export const refuseNullByteValue = (key: string, value: unknown) => {
  if (key.includes("\0") || (typeof value === "string" && value.includes("\0"))) throw invalid();
  return value;
};
