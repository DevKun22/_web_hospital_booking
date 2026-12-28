import { isProductionLike } from "../config/environment.js";
import { Request, Response, NextFunction } from "express";
import DashboardAuthService, { MOBILE_DASHBOARD_ROLES } from "../services/dashboardAuth.service.js";
import PasswordResetService from "../services/passwordReset.service.js";
import AuthSessionService from "../services/authSession.service.js";
import { AppError } from "../utils/appError.js";
import { getClientIp } from "../utils/clientIp.js";
import PolicyService from "../services/policy.service.js";
import { getRuntimeConfig } from "../config/runtimeConfig.js";

type CookieSameSite = "strict" | "lax" | "none";

const readSameSite = (): CookieSameSite => {
  const value = getRuntimeConfig().dashboardAuth.cookieSameSite;

  if (value === "strict" || value === "lax" || value === "none") {
    return value as CookieSameSite;
  }

  return isProductionLike() ? "none" : "lax";
};

const dashboardCookieOptions = {
  httpOnly: true,
  secure: isProductionLike(),
  sameSite: readSameSite(),
  path: "/",
};

const getRequestMeta = (req: Request) => ({
  ipAddress: getClientIp(req),
  userAgent: req.headers["user-agent"],
});

const setDashboardAuthCookies = async (
  res: Response,
  result: {
    accessToken: string;
    refreshToken: string;
  },
) => {
  const policy = await PolicyService.get();
  res.cookie("dashboard_token", result.accessToken, {
    ...dashboardCookieOptions,
    maxAge: policy.dashboardAccessCookieSeconds * 1000,
  });

  res.cookie("dashboard_refresh_token", result.refreshToken, {
    ...dashboardCookieOptions,
    maxAge: policy.dashboardRefreshDays * 86_400_000,
  });
};

const clearDashboardAuthCookies = (res: Response) => {
  res.clearCookie("dashboard_token", dashboardCookieOptions);
  res.clearCookie("dashboard_refresh_token", dashboardCookieOptions);
};

export const loginHandler = async (
  req: Request,
  res: Response,
) => {
  const { email, password } = req.body;

  const result = await DashboardAuthService.login(
    email,
    password,
    getRequestMeta(req).ipAddress,
  );

  return res.json({
    success: true,
    message: "OTP đã được gửi",
    data: result,
  });
};

export const verifyOtpHandler = async (
  req: Request,
  res: Response,
) => {
  const { challengeId, otp } = req.body;

  const result = await DashboardAuthService.verifyOtp(
    challengeId,
    otp,
    getRequestMeta(req),
  );

  await setDashboardAuthCookies(res, result);

  return res.json({
    success: true,
    message: "Đăng nhập thành công",
    data: {
      user: result.user,
      redirectPath: result.redirectPath,
    },
  });
};

export const refreshHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const refreshToken = req.cookies.dashboard_refresh_token;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: "Phiên đăng nhập đã hết hạn",
      });
    }

    const result = await DashboardAuthService.refreshSession(
      refreshToken,
      getRequestMeta(req),
    );

    await setDashboardAuthCookies(res, result);

    return res.json({
      success: true,
      message: "Đã làm mới phiên đăng nhập",
      data: {
        user: result.user,
        redirectPath: result.redirectPath,
      },
    });
  } catch (error) {
    if (error instanceof AppError && [401, 403].includes(error.statusCode)) {
      clearDashboardAuthCookies(res);
    }
    next(error);
  }
};

// ---- Ứng dụng di động: cùng lõi phiên với web nhưng token đi trong nội dung phản hồi (không cookie).
const mobileMeta = (req: Request) => ({
  ...getRequestMeta(req),
  deviceId: req.body.deviceId,
  deviceName: req.body.deviceName,
  platform: req.body.platform,
  appVersion: req.body.appVersion,
});

const noStore = (res: Response) => res.setHeader("Cache-Control", "no-store");

export const mobileLoginHandler = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const result = await DashboardAuthService.login(
    email,
    password,
    getRequestMeta(req).ipAddress,
    MOBILE_DASHBOARD_ROLES,
  );
  noStore(res);
  return res.json({ success: true, message: "OTP đã được gửi", data: result });
};

export const mobileVerifyOtpHandler = async (req: Request, res: Response) => {
  const { challengeId, otp } = req.body;
  const result = await DashboardAuthService.verifyOtp(
    challengeId,
    otp,
    mobileMeta(req),
    MOBILE_DASHBOARD_ROLES,
  );
  noStore(res);
  return res.json({ success: true, message: "Đăng nhập thành công", data: result });
};

export const mobileRefreshHandler = async (req: Request, res: Response) => {
  const result = await DashboardAuthService.refreshSession(
    req.body.refreshToken,
    mobileMeta(req),
    MOBILE_DASHBOARD_ROLES,
  );
  noStore(res);
  return res.json({ success: true, message: "Đã làm mới phiên đăng nhập", data: result });
};

export const mobileLogoutHandler = async (req: Request, res: Response) => {
  await DashboardAuthService.revokeSession(req.body.refreshToken);
  return res.json({ success: true, message: "Đăng xuất thành công" });
};

// Push của phiên bác sĩ trên app: token gắn vào đúng phiên đang đăng nhập, đăng xuất hoặc hết phiên thì ngừng nhận.
const mobileSession = (req: Request) => {
  const user = req.user;
  if (!user?.sessionId || !MOBILE_DASHBOARD_ROLES.includes(user.role as (typeof MOBILE_DASHBOARD_ROLES)[number])) {
    throw new AppError("Phiên đăng nhập không hợp lệ", 401, "SESSION_REVOKED");
  }
  return { sessionId: user.sessionId, userId: user.userId };
};

export const mobileRegisterPushTokenHandler = async (req: Request, res: Response) => {
  const data = await AuthSessionService.registerPushToken({
    ...mobileSession(req),
    kind: "DASHBOARD",
    pushToken: req.body.pushToken,
    platform: req.body.platform,
    appVersion: req.body.appVersion,
  });
  return res.json({ success: true, data });
};

export const mobileDisablePushTokenHandler = async (req: Request, res: Response) => {
  const data = await AuthSessionService.disablePushToken({ ...mobileSession(req), kind: "DASHBOARD" });
  return res.json({ success: true, data });
};

export const meHandler = async (
  req: Request,
  res: Response,
) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({
      success: false,
      message: "Chưa đăng nhập",
    });
  }

  const user = await DashboardAuthService.getCurrentUser(userId);

  return res.json({
    success: true,
    data: user,
  });
};

export const logoutHandler = async (req: Request, res: Response) => {
  await DashboardAuthService.revokeSession(req.cookies.dashboard_refresh_token);
  clearDashboardAuthCookies(res);

  return res.json({
    success: true,
    message: "Đăng xuất thành công",
  });
};

export const changePasswordHandler = async (
  req: Request,
  res: Response,
) => {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, message: "Chưa đăng nhập" });
  }
  await DashboardAuthService.changePassword({
    userId: req.user.userId,
    sessionId: req.user.sessionId,
    role: req.user.role,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    ipAddress: getClientIp(req),
  });
  return res.json({ success: true, message: "Đã đổi mật khẩu" });
};

export const requestPasswordResetHandler = async (req: Request, res: Response) => {
  const data = await PasswordResetService.request(req.body.email, getClientIp(req));
  return res.json({ success: true, message: "Nếu email có tài khoản nội bộ, mã đã được gửi", data });
};

export const verifyPasswordResetHandler = async (req: Request, res: Response) => {
  const data = await PasswordResetService.verify(req.body.email, req.body.otp, getClientIp(req));
  return res.json({ success: true, message: "Mã đúng", data });
};

export const completePasswordResetHandler = async (req: Request, res: Response) => {
  await PasswordResetService.complete(req.body.resetToken, req.body.newPassword, getClientIp(req));
  clearDashboardAuthCookies(res);
  return res.json({ success: true, message: "Đã đặt mật khẩu mới" });
};
