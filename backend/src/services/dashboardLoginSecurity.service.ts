import { AppError } from "../utils/appError.js";
import AuthAttemptService from "./authAttempt.service.js";

import PolicyService from "./policy.service.js";
import { getPolicyDefaults } from "../config/configurationPolicy.js";

const HOUR_MS = 60 * 60 * 1000;
const defaults = getPolicyDefaults();

export const lockSeconds = (
  failures: number,
  freeAttempts: number,
  base = defaults.dashboardPasswordBaseLockMinutes * 60,
  cap = defaults.dashboardPasswordMaxLockMinutes * 60,
) =>
  failures < freeAttempts
    ? 0
    : Math.min(cap, base * 2 ** Math.min(failures - freeAttempts, 20));

const remainingSeconds = (lastAt: Date | null, lockForSeconds: number, now = Date.now()) =>
  lastAt && lockForSeconds > 0 ? Math.max(0, Math.ceil((lastAt.getTime() + lockForSeconds * 1000 - now) / 1000)) : 0;

const limited = (retryAfterSeconds: number) =>
  new AppError("Đăng nhập tạm thời bị khóa do nhập sai nhiều lần.", 429, "LOGIN_RATE_LIMITED", { retryAfterSeconds });

class DashboardLoginSecurityService {
  // Số giây còn bị khóa của lần đăng nhập này (0 nếu được phép thử).
  private async lockedFor(email: string, ipAddress: string) {
    const policy = await PolicyService.get();
    const windowMs = policy.dashboardPasswordWindowHours * HOUR_MS;
    const lock = (failures: number, threshold: number) => lockSeconds(failures, threshold, policy.dashboardPasswordBaseLockMinutes * 60, policy.dashboardPasswordMaxLockMinutes * 60);
    const [pair, ip, account] = await Promise.all([
      AuthAttemptService.failureStats({ kind: "DASHBOARD_LOGIN", target: email, ipAddress, windowMs }),
      AuthAttemptService.failureStats({ kind: "DASHBOARD_LOGIN", ipAddress, windowMs }),
      AuthAttemptService.failureStats({ kind: "DASHBOARD_LOGIN", target: email, windowMs: HOUR_MS }),
    ]);
    const accountLock = account.count >= policy.dashboardPasswordAccountAttempts ? policy.dashboardPasswordAccountLockMinutes * 60 : 0;
    return {
      seconds: Math.max(
        remainingSeconds(pair.lastAt, lock(pair.count, policy.dashboardPasswordPairAttempts)),
        remainingSeconds(ip.lastAt, lock(ip.count, policy.dashboardPasswordIpAttempts)),
        remainingSeconds(account.lastAt, accountLock),
      ),
      attemptsLeft: Math.max(0, policy.dashboardPasswordPairAttempts - pair.count),
    };
  }

  async assertAllowed(email: string, ipAddress: string) {
    const { seconds } = await this.lockedFor(email, ipAddress);
    if (seconds > 0) throw limited(seconds);
  }

  // Ghi một lần sai và trả lỗi phù hợp: còn bao nhiêu lần thử, hoặc đã bị khóa bao lâu. Cùng một thông điệp cho mọi trường hợp
  // sai (email không tồn tại hay sai mật khẩu) để không lộ tài khoản nào có thật.
  async rejectFailure(email: string, ipAddress: string): Promise<never> {
    await AuthAttemptService.record({ kind: "DASHBOARD_LOGIN", target: email, ipAddress, success: false });
    const { seconds, attemptsLeft } = await this.lockedFor(email, ipAddress);
    if (seconds > 0) throw limited(seconds);
    throw new AppError("Email hoặc mật khẩu không chính xác", 401, "INVALID_CREDENTIALS", {
      attemptsLeft,
    });
  }

  async clearAccountFailures(email: string) {
    await AuthAttemptService.clearTarget("DASHBOARD_LOGIN", email);
  }
}

export default new DashboardLoginSecurityService();
