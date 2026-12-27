import { Request, Response } from "express";

export const notFound = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    code: "ROUTE_NOT_FOUND",
    message: "Không tìm thấy đường dẫn này.",
    requestId: req.requestId,
    errors: [],
  });
};
