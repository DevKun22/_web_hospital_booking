import { AppError } from "../utils/appError.js";
import AuthAttemptService from "./authAttempt.service.js";

// Khóa lũy tiến chống dò mật khẩu đăng nhập bảng điều khiển. Trạng thái suy ra từ bảng AuthAttempt (kind = DASHBOARD_LOGIN),
// nên đúng trên mọi instance và không cần bảng mới: số lần sai trong 24 giờ quyết định thời gian khóa, tính từ lần sai gần nhất.
//   - Cặp (tài khoản, IP): 3 lần sai miễn phí, từ lần thứ 3 khóa 5 phút rồi gấp đôi mỗi lần sai tiếp (tối đa 24 giờ).
//   - IP: 10 lần sai (mọi tài khoản) rồi khóa lũy tiến như trên, chặn một nguồn thử nhiều tài khoản.
//   - Tài khoản: 30 lần sai/giờ từ mọi IP thì khóa 30 phút, chặn tấn công phân tán mà không để kẻ lạ khóa vĩnh viễn chủ tài khoản.
// Lúc đang khóa không ghi thêm lần sai, nên thời gian khóa không bị kéo dài vô hạn bởi chính việc thử lại.
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const BASE_LOCK_SECONDS = 5 * 60;
const MAX_LOCK_SECONDS = DAY_MS / 1000;
const PAIR_FREE_ATTEMPTS = 3;
const IP_FREE_ATTEMPTS = 10;
const ACCOUNT_HOURLY_CEILING = 30;
const ACCOUNT_LOCK_SECONDS = 30 * 60;

export const lockSeconds = (failures: number, freeAttempts: number) =>
  failures < freeAttempts
    ? 0
    : Math.min(MAX_LOCK_SECONDS, BASE_LOCK_SECONDS * 2 ** Math.min(failures - freeAttempts, 20));

const remainingSeconds = (lastAt: Date | null, lockForSeconds: number, now = Date.now()) =>
  lastAt && lockForSeconds > 0 ? Math.max(0, Math.ceil((lastAt.getTime() + lockForSeconds * 1000 - now) / 1000)) : 0;

const limited = (retryAfterSeconds: number) =>
  new AppError("Đăng nhập tạm thời bị khóa do nhập sai nhiều lần.", 429, "LOGIN_RATE_LIMITED", { retryAfterSeconds });

class DashboardLoginSecurityService {
  // Số giây còn bị khóa của lần đăng nhập này (0 nếu được phép thử).
  private async lockedFor(email: string, ipAddress: string) {
    const [pair, ip, account] = await Promise.all([
      AuthAttemptService.failureStats({ kind: "DASHBOARD_LOGIN", target: email, ipAddress, windowMs: DAY_MS }),
      AuthAttemptService.failureStats({ kind: "DASHBOARD_LOGIN", ipAddress, windowMs: DAY_MS }),
      AuthAttemptService.failureStats({ kind: "DASHBOARD_LOGIN", target: email, windowMs: HOUR_MS }),
    ]);
    const accountLock = account.count >= ACCOUNT_HOURLY_CEILING ? ACCOUNT_LOCK_SECONDS : 0;
    return {
      seconds: Math.max(
        remainingSeconds(pair.lastAt, lockSeconds(pair.count, PAIR_FREE_ATTEMPTS)),
        remainingSeconds(ip.lastAt, lockSeconds(ip.count, IP_FREE_ATTEMPTS)),
        remainingSeconds(account.lastAt, accountLock),
      ),
      pairFailures: pair.count,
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
    const { seconds, pairFailures } = await this.lockedFor(email, ipAddress);
    if (seconds > 0) throw limited(seconds);
    throw new AppError("Email hoặc mật khẩu không chính xác", 401, "INVALID_CREDENTIALS", {
      attemptsLeft: Math.max(0, PAIR_FREE_ATTEMPTS - pairFailures),
    });
  }

  async clearAccountFailures(email: string) {
    await AuthAttemptService.clearTarget("DASHBOARD_LOGIN", email);
  }
}

export default new DashboardLoginSecurityService();
