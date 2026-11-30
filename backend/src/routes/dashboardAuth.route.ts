import { Router } from "express";

import { validate } from "../middlewares/validate.middleware.js";

import {
  loginHandler,
  verifyOtpHandler,
  meHandler,
  refreshHandler,
  logoutHandler,
  mobileLoginHandler,
  mobileVerifyOtpHandler,
  mobileRefreshHandler,
  mobileLogoutHandler,
  changePasswordHandler,
} from "../controllers/dashboardAuth.controller.js";

import {
  dashboardLoginSchema,
  dashboardVerifyOtpSchema,
  dashboardChangePasswordSchema,
  dashboardMobileVerifyOtpSchema,
  dashboardMobileRefreshSchema,
  dashboardMobileLogoutSchema,
} from "../validations/dashboardAuth.validation.js";

import { authDashboardAllowPasswordChange } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/login", validate(dashboardLoginSchema), loginHandler);

router.post(
  "/verify-otp",
  validate(dashboardVerifyOtpSchema),
  verifyOtpHandler,
);

router.post("/refresh", refreshHandler);

// Ứng dụng di động (hiện chỉ bác sĩ): token trong nội dung phản hồi, gửi lại bằng Authorization: Bearer.
router.post("/mobile/login", validate(dashboardLoginSchema), mobileLoginHandler);
router.post("/mobile/verify-otp", validate(dashboardMobileVerifyOtpSchema), mobileVerifyOtpHandler);
router.post("/mobile/refresh", validate(dashboardMobileRefreshSchema), mobileRefreshHandler);
router.post("/mobile/logout", validate(dashboardMobileLogoutSchema), mobileLogoutHandler);

router.get("/me", authDashboardAllowPasswordChange, meHandler);

router.post(
  "/change-password",
  authDashboardAllowPasswordChange,
  validate(dashboardChangePasswordSchema),
  changePasswordHandler,
);

router.post("/logout", logoutHandler);

export default router;
