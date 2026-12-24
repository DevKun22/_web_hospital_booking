import { prisma } from "../config/prisma.js";
import { logger } from "../observability/logger.js";
import type { OtpDeliveryJobData } from "../queues/background.queue.js";
import OtpSenderService from "./otpSender.service.js";

// Nơi gửi đã nhận việc nhưng dừng giữa chừng (tiến trình bị tắt) thì sau chừng này nơi khác được nhận lại.
const CLAIM_LEASE_MS = 30_000;

// Làm tròn về phút khi còn từ một phút, để thư ghi "5 phút" thay vì "298 giây".
const remainingSeconds = (expiresAt: Date) => {
  const seconds = Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000));
  return seconds >= 60 ? Math.round(seconds / 60) * 60 : seconds;
};

/**
 * Gửi email OTP, dùng chung cho worker và đường gửi thẳng. Mỗi mã chỉ một nơi được gửi: phải nhận việc trên bản ghi trước khi gửi,
 * nên hàng đợi chạy lại muộn không gửi mã đã hết hạn, đã dùng hoặc đã gửi.
 */
class OtpDeliveryService {
  // Hàng đợi bình thường gửi trong vài giây; quá mức này coi như worker không chạy.
  fallbackDelayMs = 10_000;

  // `deliveredAt` của mã chưa gửi xong là lúc nhận việc; gửi xong thì là lúc gửi.
  private async claim(otpCodeId: string) {
    const now = new Date();
    const { count } = await prisma.otpCode.updateMany({
      where: {
        id: otpCodeId,
        usedAt: null,
        expiresAt: { gt: now },
        deliveryStatus: { not: "SENT" },
        OR: [{ deliveredAt: null }, { deliveredAt: { lte: new Date(now.getTime() - CLAIM_LEASE_MS) } }],
      },
      data: { deliveredAt: now },
    });
    return count === 1;
  }

  /** Trả về SKIPPED khi mã không cần gửi nữa hoặc nơi khác đang gửi. Gửi lỗi thì ghi FAILED rồi ném lỗi để nơi gọi thử lại. */
  async deliver({ otpCodeId, email, purpose, otp }: OtpDeliveryJobData): Promise<"SENT" | "SKIPPED"> {
    if (!(await this.claim(otpCodeId))) return "SKIPPED";
    const { expiresAt } = await prisma.otpCode.findUniqueOrThrow({ where: { id: otpCodeId }, select: { expiresAt: true } });

    try {
      // Hạn ghi trong thư tính từ lúc gửi thật, không phải lúc xếp hàng.
      await OtpSenderService.send({ email, purpose, otp, expiresInSeconds: remainingSeconds(expiresAt) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không gửi được OTP";
      await prisma.otpCode.update({
        where: { id: otpCodeId },
        data: { deliveryStatus: "FAILED", deliveryError: message.slice(0, 1000), deliveredAt: null },
      });
      throw error;
    }

    await prisma.otpCode.update({
      where: { id: otpCodeId },
      data: { deliveryStatus: "SENT", deliveryError: null, deliveredAt: new Date() },
    });
    return "SENT";
  }

  /** Gửi thẳng, không qua hàng đợi. Không ném lỗi: người dùng chỉ cần biết OTP đã gửi hay chưa. */
  async deliverDirectly(delivery: OtpDeliveryJobData): Promise<"PENDING" | "SENT" | "FAILED"> {
    try {
      return (await this.deliver(delivery)) === "SENT" ? "SENT" : "PENDING";
    } catch (error) {
      logger.error("[OTP_DIRECT] Cannot deliver OTP directly:", error instanceof Error ? error.message : error);
      return "FAILED";
    }
  }

  /**
   * Hàng đợi đã nhận nhưng worker có thể không chạy (Redis lỗi sau đó, hết hạn mức): sau một lúc mà mã vẫn chưa gửi thì gửi thẳng.
   * Mã chỉ nằm trong bộ nhớ tiến trình, không lưu dạng đọc được; tiến trình tắt trong lúc chờ thì người dùng bấm gửi lại.
   */
  scheduleFallback(delivery: OtpDeliveryJobData) {
    setTimeout(() => {
      void this.deliverDirectly(delivery).then((status) => {
        if (status === "SENT") logger.warn(`[OTP_FALLBACK] queue did not deliver otp=${delivery.otpCodeId}, sent directly`);
      });
    }, this.fallbackDelayMs).unref();
  }
}

export default new OtpDeliveryService();
