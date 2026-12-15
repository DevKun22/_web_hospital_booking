import { Router } from "express";
import {
  abandonPendingAppointmentHandler,
  createAppointmentHandler,
  resendAppointmentOtpHandler,
  verifyAppointmentOtpHandler,
} from "../controllers/appointment.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { optionalAuthPatient } from "../middlewares/patientAuth.middleware.js";
import {
  bookingCreateIpLimiter,
  bookingCreateEmailLimiter,
} from "../middlewares/publicRateLimits.js";
import {
  abandonPendingAppointmentSchema,
  createAppointmentSchema,
  verifyAppointmentOtpSchema,
} from "../validations/appointment.validation.js";

// Đặt lịch public. Tra cứu, hủy, xem kết quả, hóa đơn và đánh giá đều đi qua
// cổng người khám /api/v1/me sau khi đăng nhập bằng OTP.
const router = Router();

router.post(
  "/",
  // Nhận diện người đặt trước giới hạn tần suất: người đã đăng nhập (web gọi qua máy chủ Next nên mọi người dùng web cùng một IP) được
  // tính theo tài khoản, khách tính theo IP. Token sai trả 401 ngay, không tốn lượt giới hạn của ai.
  optionalAuthPatient,
  bookingCreateIpLimiter,
  bookingCreateEmailLimiter,
  validate(createAppointmentSchema),
  createAppointmentHandler,
);
router.post("/:id/resend-otp", resendAppointmentOtpHandler);
router.delete(
  "/:id/pending",
  validate(abandonPendingAppointmentSchema),
  abandonPendingAppointmentHandler,
);
router.post(
  "/:id/verify-otp",
  validate(verifyAppointmentOtpSchema),
  verifyAppointmentOtpHandler,
);

export default router;
