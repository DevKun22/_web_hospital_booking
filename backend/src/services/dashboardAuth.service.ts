import { maskContact } from "../utils/maskContact.js";
import type { SignOptions } from "jsonwebtoken";
import { prisma } from "../config/prisma.js";
import AuthOtpService from "./authOtp.service.js";
import { generateDashboardAccessToken } from "../utils/jwt.js";
import { AppError } from "../utils/appError.js";
import type { OtpPurpose, Role } from "../../generated/prisma/enums.js";
import AuthSessionService, {
  type SessionMeta,
} from "./authSession.service.js";
import DashboardLoginSecurityService from "./dashboardLoginSecurity.service.js";
import { STAFF_ROLES, type StaffRole } from "../config/permissions.js";
import { getRolePermissions } from "./rbac.service.js";
import AuditLogService from "./auditLog.service.js";
import {
  comparePassword,
  DUMMY_PASSWORD_HASH,
  hashPassword,
} from "../utils/password.js";
import { getRuntimeConfig } from "../config/runtimeConfig.js";

const DASHBOARD_ROLES: Role[] = [...STAFF_ROLES];

/** Vai được đăng nhập bằng ứng dụng di động. Hiện chỉ bác sĩ; mở thêm vai khác là thêm vào đây. */
export const MOBILE_DASHBOARD_ROLES: readonly Role[] = ["DOCTOR"];

const assertRoleAllowed = (role: Role, allowed?: readonly Role[]) => {
  if (allowed && !allowed.includes(role)) {
    throw new AppError("Vai trò này chưa dùng được trên ứng dụng di động", 403, "ROLE_NOT_ALLOWED_ON_MOBILE");
  }
};
const MAX_CHALLENGE_ATTEMPTS = 5;
const CHALLENGE_EXPIRES_SECONDS = 5 * 60;
const dashboardAuthConfig = getRuntimeConfig().dashboardAuth;
const ACCESS_TOKEN_EXPIRES_IN =
  dashboardAuthConfig.accessTokenExpiresIn as SignOptions["expiresIn"];
const REFRESH_TOKEN_DAYS = dashboardAuthConfig.refreshTokenDays;
const dashboardPurposeByRole: Record<StaffRole, OtpPurpose> = {
  ADMIN: "ADMIN_LOGIN",
  DOCTOR: "DOCTOR_LOGIN",
  STAFF: "STAFF_LOGIN",
  PHARMACIST: "PHARMACIST_LOGIN",
};

const redirectPathByRole: Record<StaffRole, string> = {
  ADMIN: "/admin/dashboard",
  DOCTOR: "/doctor/dashboard",
  STAFF: "/staff/dashboard",
  PHARMACIST: "/pharmacist/dashboard",
};

const isDashboardRole = (role: Role): role is StaffRole =>
  DASHBOARD_ROLES.includes(role);

const toSafeDashboardUser = (user: {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: Role;
  avatar: string | null;
  mustChangePassword?: boolean;
}) => ({
  id: user.id,
  fullName: user.fullName,
  phone: user.phone,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  mustChangePassword: user.mustChangePassword ?? false,
});

const getRefreshExpiresAt = () =>
  new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);

const createAccessToken = (
  user: { id: string; role: Role },
  sessionId: string,
) =>
  generateDashboardAccessToken(
    {
      userId: user.id,
      role: user.role,
      sessionId,
    },
    ACCESS_TOKEN_EXPIRES_IN,
  );

class DashboardAuthService {
  async login(email: string, password: string, ipAddress: string, allowedRoles?: readonly Role[]) {
    await DashboardLoginSecurityService.assertAllowed(email, ipAddress);

    const user = await prisma.user.findUnique({
      where: { email },
    });

    const validPassword = await comparePassword(
      password,
      user?.password || DUMMY_PASSWORD_HASH,
    );

    if (!user || !user.password || !validPassword) {
      return DashboardLoginSecurityService.rejectFailure(email, ipAddress);
    }

    if (!user.isActive) {
      throw new AppError("Tài khoản đã bị khóa", 403);
    }

    if (!isDashboardRole(user.role)) {
      throw new AppError("Không có quyền truy cập dashboard", 403);
    }
    assertRoleAllowed(user.role, allowedRoles);

    await DashboardLoginSecurityService.clearAccountFailures(email);

    const purpose = dashboardPurposeByRole[user.role];
    const expiresAt = new Date(Date.now() + CHALLENGE_EXPIRES_SECONDS * 1000);

    const challenge = await prisma.dashboardLoginChallenge.create({
      data: {
        userId: user.id,
        purpose,
        ipAddress,
        expiresAt,
      },
    });

    let otp: Awaited<ReturnType<typeof AuthOtpService.sendOtp>>;

    try {
      otp = await AuthOtpService.sendOtp(user.email, purpose, ipAddress, {
        challengeId: challenge.id,
        userId: user.id,
      });
    } catch (error) {
      await prisma.dashboardLoginChallenge.delete({
        where: {
          id: challenge.id,
        },
      });

      throw error;
    }

    // Không trả lại email đầy đủ: chỉ bản đã che để người dùng nhận ra nơi nhận mã.
    return {
      challengeId: challenge.id,
      otpTarget: maskContact(otp.email),
      otpDeliveryStatus: otp.deliveryStatus,
      debugOtp: otp.debugOtp,
      expiresAt: challenge.expiresAt,
      expiresIn: CHALLENGE_EXPIRES_SECONDS,
      otpExpiresAt: otp.expiresAt,
      otpExpiresIn: otp.expiresIn,
    };
  }

  async verifyOtp(
    challengeId: string,
    otp: string,
    meta: SessionMeta = {},
    allowedRoles?: readonly Role[],
  ) {
    const challenge = await prisma.dashboardLoginChallenge.findUnique({
      where: {
        id: challengeId,
      },
      include: {
        user: true,
        otpCodes: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
        },
      },
    });

    if (!challenge) {
      throw new AppError("Challenge không hợp lệ", 401);
    }

    if (challenge.usedAt) {
      throw new AppError("Challenge đã được sử dụng", 401);
    }

    if (challenge.expiresAt <= new Date()) {
      throw new AppError("Challenge đã hết hạn", 401);
    }

    if (challenge.attempts >= MAX_CHALLENGE_ATTEMPTS) {
      throw new AppError("Bạn đã nhập sai OTP quá nhiều lần", 429);
    }

    const { user } = challenge;
    const latestOtp = challenge.otpCodes[0];
    const otpTarget = latestOtp?.email || user.email;

    if (!user.isActive) {
      throw new AppError("Tài khoản đã bị khóa", 403);
    }

    if (!isDashboardRole(user.role)) {
      throw new AppError("Không có quyền truy cập dashboard", 403);
    }
    assertRoleAllowed(user.role, allowedRoles);

    try {
      await AuthOtpService.verifyOtp(otpTarget, otp, challenge.purpose, {
        challengeId: challenge.id,
        ipAddress: challenge.ipAddress || undefined,
      });
    } catch (error) {
      await prisma.dashboardLoginChallenge.update({
        where: {
          id: challenge.id,
        },
        data: {
          attempts: {
            increment: 1,
          },
        },
      });

      // Báo số lần nhập mã còn lại của phiên đăng nhập này để giao diện nhắc người dùng.
      if (error instanceof AppError && error.statusCode < 500 && error.attemptsLeft === undefined) {
        error.attemptsLeft = Math.max(0, MAX_CHALLENGE_ATTEMPTS - (challenge.attempts + 1));
      }
      throw error;
    }

    await prisma.dashboardLoginChallenge.update({
      where: {
        id: challenge.id,
      },
      data: {
        usedAt: new Date(),
      },
    });

    const refreshExpiresAt = getRefreshExpiresAt();
    const authSession = await AuthSessionService.create({
      userId: user.id,
      kind: "DASHBOARD",
      expiresAt: refreshExpiresAt,
      meta,
    });

    return {
      accessToken: createAccessToken(user, authSession.session.id),
      refreshToken: authSession.refreshToken,
      refreshExpiresAt,
      user: toSafeDashboardUser(user),
      redirectPath: redirectPathByRole[user.role],
    };
  }

  async refreshSession(
    refreshToken: string,
    meta: SessionMeta = {},
    allowedRoles?: readonly Role[],
  ) {
    const refreshExpiresAt = getRefreshExpiresAt();
    const rotated = await AuthSessionService.rotate({
      refreshToken,
      kind: "DASHBOARD",
      expiresAt: refreshExpiresAt,
      meta,
    });
    const { user } = rotated;

    if (!user.isActive) {
      throw new AppError("Tài khoản đã bị khóa", 403);
    }

    if (!isDashboardRole(user.role)) {
      throw new AppError("Không có quyền truy cập dashboard", 403);
    }
    assertRoleAllowed(user.role, allowedRoles);

    return {
      accessToken: createAccessToken(user, rotated.session.id),
      refreshToken: rotated.refreshToken,
      refreshExpiresAt,
      user: toSafeDashboardUser(user),
      redirectPath: redirectPathByRole[user.role],
    };
  }

  async revokeSession(refreshToken?: string) {
    if (!refreshToken) return;

    await AuthSessionService.revokeByRefreshToken(refreshToken, "DASHBOARD");
  }

  async getCurrentUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        role: true,
        avatar: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!user) {
      throw new AppError("Tài khoản không tồn tại", 401);
    }

    if (!user.isActive) {
      throw new AppError("Tài khoản đã bị khóa", 403);
    }

    if (!isDashboardRole(user.role)) {
      throw new AppError("Không có quyền truy cập dashboard", 403);
    }

    return {
      ...toSafeDashboardUser(user),
      permissions: await getRolePermissions(user.role),
    };
  }

  // Người dùng tự đổi mật khẩu: phải biết mật khẩu hiện tại, các phiên khác bị thu hồi.
  async changePassword(input: {
    userId: string;
    sessionId?: string;
    role: string;
    currentPassword: string;
    newPassword: string;
    ipAddress?: string;
  }) {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      select: { password: true },
    });
    const valid =
      !!user?.password &&
      (await comparePassword(input.currentPassword, user.password));
    if (!valid) throw new AppError("Mật khẩu hiện tại không chính xác", 400);
    if (input.currentPassword === input.newPassword) {
      throw new AppError("Mật khẩu mới phải khác mật khẩu hiện tại", 400);
    }

    const password = await hashPassword(input.newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: input.userId },
        data: {
          password,
          mustChangePassword: false,
        },
      });
      await AuthSessionService.revokeAllForUser(
        {
          userId: input.userId,
          kind: "DASHBOARD",
          exceptSessionId: input.sessionId,
        },
        tx,
      );
      await AuditLogService.record(
        {
          actor: { userId: input.userId, role: input.role },
          action: "PASSWORD_CHANGED",
          targetType: "USER",
          targetId: input.userId,
          ipAddress: input.ipAddress,
        },
        tx,
      );
    });
  }
}

export default new DashboardAuthService();
