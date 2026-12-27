import { NextFunction, Request, Response } from "express";
import { ZodSchema } from "zod";
import "../validations/fields.js";

export const validate =
  (schema: ZodSchema) => (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));

      return res.status(400).json({
        success: false,
        code: "VALIDATION_ERROR",
        // Chỉ sai một ô thì nói luôn sai gì, để nơi chỉ hiện câu chung cũng đủ rõ.
        message: errors.length === 1 ? errors[0].message : "Dữ liệu không hợp lệ",
        requestId: req.requestId,
        errors,
      });
    }

    req.body = result.data;
    next();
  };
