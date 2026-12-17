import type { Request, RequestHandler } from "express";
import type { Redis } from "ioredis";

import { isRateLimitEnabled } from "../config/environment.js";
import { getCacheRedisClient } from "../services/cacheRedis.service.js";
import {
  reportRedisAvailable,
  reportRedisUnavailable,
} from "../services/redisHealth.service.js";
import { AppError } from "../utils/appError.js";
import { logger } from "../observability/logger.js";
import { getRuntimeConfig } from "../config/runtimeConfig.js";

// Giới hạn tần suất theo cửa sổ cố định. Đếm bằng Redis khi có (dùng chung giữa
// các tiến trình), nếu không có hoặc Redis lỗi thì đếm trong bộ nhớ tiến trình
// theo policy degraded riêng của từng endpoint.

type RateLimitHit = {
  count: number;
  resetAt: number;
  degraded?: boolean;
};

export type RateLimitStore = {
  hit(key: string, windowMs: number): Promise<RateLimitHit>;
};

const MAX_MEMORY_BUCKETS = 100_000;
const MEMORY_SWEEP_INTERVAL_MS = 60_000;

export const createMemoryRateLimitStore = (
  now: () => number = Date.now,
): RateLimitStore => {
  const buckets = new Map<string, RateLimitHit>();
  let lastSweepAt = now();

  return {
    async hit(key, windowMs) {
      const current = now();

      if (
        current - lastSweepAt >= MEMORY_SWEEP_INTERVAL_MS ||
        buckets.size > MAX_MEMORY_BUCKETS
      ) {
        for (const [bucketKey, bucket] of buckets) {
          if (bucket.resetAt <= current) buckets.delete(bucketKey);
        }
        if (buckets.size > MAX_MEMORY_BUCKETS) buckets.clear();
        lastSweepAt = current;
      }

      const bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= current) {
        const fresh = { count: 1, resetAt: current + windowMs };
        buckets.set(key, fresh);
        return { ...fresh };
      }

      bucket.count += 1;
      return { ...bucket };
    },
  };
};

type RedisLike = Pick<Redis, "multi" | "pexpire">;

export const createRedisRateLimitStore = (
  client: RedisLike,
  now: () => number = Date.now,
): RateLimitStore => ({
  async hit(key, windowMs) {
    const results = await client.multi().incr(key).pttl(key).exec();
    if (!results || results.length !== 2) {
      throw new Error("Unexpected Redis response for rate limit");
    }

    const [[incrError, count], [ttlError, ttl]] = results as [
      [Error | null, number],
      [Error | null, number],
    ];
    if (incrError || ttlError) throw incrError || ttlError;

    // Khóa mới, hoặc khóa mất TTL (tiến trình chết giữa INCR và PEXPIRE): đặt lại
    // hạn để không bao giờ chặn vĩnh viễn.
    let remainingMs = ttl;
    if (count === 1 || ttl < 0) {
      await client.pexpire(key, windowMs);
      remainingMs = windowMs;
    }

    return { count, resetAt: now() + remainingMs };
  },
});

const WARN_INTERVAL_MS = 60_000;
let lastWarnAt = 0;
const warnStoreFailure = (error: unknown) => {
  const current = Date.now();
  if (current - lastWarnAt < WARN_INTERVAL_MS) return;
  lastWarnAt = current;
  logger.warn(
    `[RATE_LIMIT] Redis unavailable, using in-memory counters: ${
      error instanceof Error ? error.message : "unknown error"
    }`,
  );
};

// `cooldownMs` > 0: sau khi kho chính lỗi thì tạm bỏ qua nó trong khoảng đó, không gọi Redis ở từng request
// (tránh thêm độ trễ và thêm lệnh vô ích khi Redis đang lỗi hoặc hết hạn mức).
export const createFallbackRateLimitStore = (
  primary: RateLimitStore,
  fallback: RateLimitStore,
  options: { cooldownMs?: number; now?: () => number } = {},
): RateLimitStore => {
  const cooldownMs = options.cooldownMs ?? 0;
  const now = options.now ?? Date.now;
  let skipPrimaryUntil = 0;

  return {
    async hit(key, windowMs) {
      if (cooldownMs > 0 && now() < skipPrimaryUntil) {
        return { ...(await fallback.hit(key, windowMs)), degraded: true };
      }
      try {
        const hit = await primary.hit(key, windowMs);
        reportRedisAvailable("cache", "rate-limit");
        return hit;
      } catch (error) {
        warnStoreFailure(error);
        reportRedisUnavailable("cache", "rate-limit", error);
        if (cooldownMs > 0) skipPrimaryUntil = now() + cooldownMs;
        return { ...(await fallback.hit(key, windowMs)), degraded: true };
      }
    },
  };
};

const RATE_LIMIT_PRIMARY_COOLDOWN_MS = 30_000;

const createDegradedRateLimitStore = (store: RateLimitStore): RateLimitStore => ({
  async hit(key, windowMs) {
    return { ...(await store.hit(key, windowMs)), degraded: true };
  },
});

let defaultStore: RateLimitStore | null = null;

const getDefaultStore = (): RateLimitStore => {
  if (defaultStore) return defaultStore;

  if (getRuntimeConfig().redis.rateLimitStore === "memory") {
    // Một instance: đếm trong bộ nhớ là đủ chính xác và không tốn lệnh Redis nào (xem REDIS_PROFILE).
    defaultStore = createMemoryRateLimitStore();
    return defaultStore;
  }

  const memory = createMemoryRateLimitStore();
  const client = getCacheRedisClient();
  if (!client) {
    defaultStore = createDegradedRateLimitStore(memory);
    return defaultStore;
  }

  defaultStore = createFallbackRateLimitStore(
    createRedisRateLimitStore(client),
    memory,
    { cooldownMs: RATE_LIMIT_PRIMARY_COOLDOWN_MS },
  );
  return defaultStore;
};

type RateLimitThreshold = {
  windowMs: number;
  max: number;
  degraded?: { mode: "enforce"; max: number } | { mode: "allow" };
};

type RateLimitOptions = {
  // Tên chính sách, dùng làm tiền tố khóa đếm.
  name: string;
  // Trả null/rỗng để bỏ qua giới hạn cho request này.
  key: (req: Request) => string | null | undefined;
  message?: string;
  store?: RateLimitStore;
  enabled?: () => boolean;
  now?: () => number;
  // Nếu cả Redis lẫn bộ đếm dự phòng cùng lỗi, endpoint nhạy cảm có thể chặn
  // yêu cầu thay vì vô tình chạy không còn lớp bảo vệ.
  failureMode?: "allow" | "deny";
} & (RateLimitThreshold | { resolve: () => Promise<RateLimitThreshold> });

const RATE_LIMIT_CODE = "RATE_LIMITED";
const RATE_LIMIT_UNAVAILABLE_CODE = "RATE_LIMIT_UNAVAILABLE";
const DEFAULT_MESSAGE = "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.";
const UNAVAILABLE_MESSAGE =
  "Hệ thống bảo vệ đang tạm thời gián đoạn. Vui lòng thử lại sau ít phút.";

export const rateLimit = (options: RateLimitOptions): RequestHandler => {
  const now = options.now ?? Date.now;
  const enabled = options.enabled ?? isRateLimitEnabled;

  return async (req, res, next) => {
    if (!enabled()) return next();

    const identity = options.key(req);
    if (!identity) return next();

    try {
      const current = "resolve" in options ? await options.resolve() : options;
      const store = options.store ?? getDefaultStore();
      const hit = await store.hit(
        `rl:${options.name}:${identity}`,
        current.windowMs,
      );
      const effectiveMax = hit.degraded
        ? current.degraded?.mode === "allow"
          ? Number.POSITIVE_INFINITY
          : current.degraded?.max ?? current.max
        : current.max;

      if (hit.count > effectiveMax) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((hit.resetAt - now()) / 1000),
        );
        res.setHeader("Retry-After", String(retryAfterSeconds));
        return next(
          new AppError(options.message || DEFAULT_MESSAGE, 429, RATE_LIMIT_CODE),
        );
      }
    } catch (error) {
      warnStoreFailure(error);
      if (options.failureMode === "deny") {
        res.setHeader("Retry-After", "60");
        return next(
          new AppError(
            UNAVAILABLE_MESSAGE,
            503,
            RATE_LIMIT_UNAVAILABLE_CODE,
          ),
        );
      }
    }

    return next();
  };
};
