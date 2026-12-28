import { createHash } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { STAFF_ROLES } from "../config/permissions.js";
import { AppError } from "../utils/appError.js";
import { generatePasswordResetToken, readPasswordResetToken } from "../utils/jwt.js";
import { comparePassword, hashPassword } from "../utils/password.js";
import AuditLogService from "./auditLog.service.js";
import AuthOtpService from "./authOtp.service.js";
import AuthSessionService from "./authSession.service.js";
import DashboardLoginSecurityService from "./dashboardLoginSecurity.service.js";
import OutboxEventService from "./outboxEvent.service.js";

// Quên mật khẩu của tài khoản nội bộ (người khám đăng nhập bằng mã email nên không có mật khẩu).
// Ba bước: xin mã → nhập đúng mã thì nhận giấy phép ngắn hạn → đặt mật khẩu mới.
// Email có tài khoản hay không đều nhận cùng câu trả lời, cùng giới hạn và cùng độ trễ, để không dò được ai là nhân sự.

const PURPOSE = "PASSWORD_RESET" as const;

const markOf = (passwordHash: string | null) => createHash("sha256").update(`reset:${passwordHash ?? ""}`).digest("hex").slice(0, 32);
const expired = () => new AppError("Lượt đặt lại đã hết hạn hoặc đã dùng. Hãy lấy mã mới.", 400, "PASSWORD_RESET_EXPIRED");

class PasswordResetService {
  private findAccount(where: { email: string } | { id: string }) {
    return prisma.user.findFirst({
      where: { ...where, isActive: true, role: { in: [...STAFF_ROLES] } },
      select: { id: true, email: true, role: true, password: true },
    });
  }

  async request(email: string, ipAddress: string) {
    const user = await this.findAccount({ email });
    const otp = await AuthOtpService.sendOtp(email, PURPOSE, ipAddress, { userId: user?.id, decoy: !user });
    return { expiresIn: otp.expiresIn, resendAfterSeconds: otp.resendAfterSeconds, debugOtp: otp.debugOtp };
  }

  async verify(email: string, otp: string, ipAddress: string) {
    try {
      await AuthOtpService.verifyOtp(email, otp, PURPOSE, { ipAddress });
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 401) {
        throw new AppError("Mã không đúng, đã hết hạn hoặc đã dùng.", 400, "PASSWORD_RESET_CODE_INVALID");
      }
      throw error;
    }
    const user = await this.findAccount({ email });
    if (!user) throw expired();
    const expiresIn = await AuthOtpService.validitySeconds();
    return { resetToken: generatePasswordResetToken(user.id, markOf(user.password), expiresIn), expiresIn };
  }

  async complete(resetToken: string, newPassword: string, ipAddress: string) {
    const permit = readPasswordResetToken(resetToken);
    const user = permit && (await this.findAccount({ id: permit.userId }));
    if (!permit || !user || markOf(user.password) !== permit.mark) throw expired();
    if (user.password && (await comparePassword(newPassword, user.password))) {
      throw new AppError("Mật khẩu mới phải khác mật khẩu cũ", 400, "PASSWORD_UNCHANGED");
    }

    const password = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      // Điều kiện theo mật khẩu cũ: hai yêu cầu cùng lúc với một giấy phép thì chỉ một yêu cầu đổi được.
      const updated = await tx.user.updateMany({ where: { id: user.id, isActive: true, password: user.password }, data: { password, mustChangePassword: false } });
      if (updated.count !== 1) throw expired();
      await AuthSessionService.revokeAllForUser({ userId: user.id, kind: "DASHBOARD" }, tx);
      const audit = await AuditLogService.record(
        { actor: { userId: user.id, role: user.role }, action: "PASSWORD_RESET_BY_EMAIL", targetType: "USER", targetId: user.id, ipAddress },
        tx,
      );
      await OutboxEventService.enqueueAccountChangeNotice({ email: user.email, changes: ["PASSWORD_RESET_BY_EMAIL"], dedupeKey: `audit:${audit.id}:account-change-notice` }, tx);
    });
    // Nhập sai mật khẩu cũ nhiều lần rồi mới bấm quên: không bắt chờ hết khóa sau khi đã đặt lại.
    await DashboardLoginSecurityService.clearAccountFailures(user.email.toLowerCase());
  }
}

export default new PasswordResetService();
