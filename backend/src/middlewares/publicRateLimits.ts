import { getClientIp } from "../utils/clientIp.js";
import PolicyService from "../services/policy.service.js";
import type { PolicyKey } from "../config/configurationPolicy.js";
import { rateLimit } from "./rateLimit.middleware.js";

// Chính sách giới hạn cho các endpoint công khai tốn tài nguyên. Các endpoint
// OTP và đăng nhập đã có giới hạn riêng trong AuthOtpService / dashboardLoginSecurity.

const MINUTE_MS = 60_000;

const resolveLimit = (maxKey: PolicyKey, window: PolicyKey | number, fallbackKey?: PolicyKey) => async () => {
  const policy = await PolicyService.get();
  const max = policy[maxKey];
  return {
    windowMs: (typeof window === "number" ? window : policy[window]) * MINUTE_MS,
    max,
    degraded: fallbackKey
      ? { mode: "enforce" as const, max: Math.min(policy[fallbackKey], max) }
      : { mode: "allow" as const },
  };
};

const bodyEmail = (body: unknown) => {
  const value = (body as { patientEmail?: unknown } | undefined)?.patientEmail;
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.includes("@") && email.length >= 5 ? email : null;
};

// Giới hạn tần suất tạo lịch chỉ là lưới chặn lũ yêu cầu (tự động hóa, dò email), KHÔNG phải cách chặn việc giữ chỗ hàng loạt: việc
// đó do trần số lịch đang chờ OTP theo email (MAX_OPEN_HOLDS_PER_EMAIL) và việc nhả chỗ khi hết hạn giữ. Mọi yêu cầu đều bị tính, kể
// cả lần bị từ chối, vì lần bị từ chối chính là phép dò email; nên ngưỡng phải đủ rộng để người dùng đúng quy trình (sửa thông tin, đổi
// giờ, thử lại) không chạm tới, và IP chung của một cơ sở khám (nhiều người cùng mạng) không bị khóa lẫn nhau.
/** Người đã đăng nhập tính theo tài khoản, khách theo IP (cùng cách với chatbot). */
export const bookingCreateLimiterKey = (req: { patient?: { userId?: string } | undefined } & Parameters<typeof getClientIp>[0]) =>
  req.patient?.userId ? `user:${req.patient.userId}` : getClientIp(req);

export const bookingCreateIpLimiter = rateLimit({
  name: "booking-create-ip",
  resolve: resolveLimit("bookingRequestsPerActor", "bookingRequestWindowMinutes", "bookingRequestsPerActorFallback"),
  failureMode: "deny",
  key: (req) => bookingCreateLimiterKey(req),
  message: "Có quá nhiều yêu cầu đặt lịch từ mạng của bạn. Vui lòng thử lại sau ít phút.",
});

export const bookingCreateEmailLimiter = rateLimit({
  name: "booking-create-email",
  resolve: resolveLimit("bookingRequestsPerEmail", "bookingRequestWindowMinutes", "bookingRequestsPerEmailFallback"),
  failureMode: "deny",
  key: (req) => bodyEmail(req.body),
  message: "Có quá nhiều yêu cầu đặt lịch với email này. Vui lòng thử lại sau ít phút.",
});

export const searchLimiter = rateLimit({
  name: "search",
  resolve: resolveLimit("searchRequestsPerMinute", 1),
  key: (req) => getClientIp(req),
});

// Chatbot gọi mô hình AI có chi phí, giới hạn chặt hơn tìm kiếm.
export const chatbotMessageLimiter = rateLimit({
  name: "chatbot-message",
  resolve: resolveLimit("chatRequestsPerMinute", 1, "chatRequestsFallback"),
  failureMode: "deny",
  key: (req) => (req.patient?.userId ? `user:${req.patient.userId}` : getClientIp(req)),
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const chatbotSessionKey = (req: { body?: unknown }) => {
  const value = (req.body as { sessionId?: unknown } | undefined)?.sessionId;
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
};

// Giới hạn theo phiên trò chuyện, bên cạnh giới hạn theo IP: một phiên không thể dồn nhiều lượt gọi AI trong thời gian ngắn,
// và có trần mỗi ngày. Tin đầu tiên chưa có sessionId nên chỉ chịu giới hạn theo IP.
export const chatbotSessionBurstLimiter = rateLimit({
  name: "chatbot-session-burst",
  resolve: resolveLimit("chatSessionRequestsPerMinute", 1, "chatSessionMinuteFallback"),
  failureMode: "deny",
  key: chatbotSessionKey,
  message: "Bạn nhắn hơi nhanh, đợi một lát rồi hỏi tiếp nhé.",
});

export const chatbotSessionDailyLimiter = rateLimit({
  name: "chatbot-session-daily",
  resolve: resolveLimit("chatSessionRequestsPerDay", 24 * 60, "chatSessionDayFallback"),
  failureMode: "deny",
  key: chatbotSessionKey,
  message: "Phiên trò chuyện này đã đạt giới hạn trong ngày. Bạn thử lại vào ngày mai hoặc nhờ nhân viên hỗ trợ nhé.",
});
