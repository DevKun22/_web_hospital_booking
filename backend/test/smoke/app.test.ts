import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";

import { startHttpServer } from "../support/http.js";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  "postgresql://phase0:phase0@127.0.0.1:5432/hospital_booking_test";
process.env.REDIS_URL = "";
process.env.QUEUE_REDIS_URL = "";
process.env.JWT_SECRET = "phase0_test_jwt_secret_at_least_32_chars";
process.env.OTP_SECRET = "phase0_test_otp_secret_at_least_32_chars";

const { createApp } = await import("../../src/app.js");
const { responseCompression } = await import(
  "../../src/middlewares/responseCompression.middleware.js"
);
const {
  getAppointmentReminderLeadMinutes,
  getDatabaseTransactionMaxWaitMs,
  getDatabaseTransactionTimeoutMs,
  getDatabasePoolBudget,
  getDatabasePoolConnectionTimeoutMs,
  getDatabasePoolIdleTimeoutMs,
  getDatabasePoolSize,
  getHttpHeadersTimeoutMs,
  getHttpKeepAliveTimeoutMs,
  getHttpMaxRequestsPerSocket,
  getHttpRequestTimeoutMs,
  getReadinessCacheMs,
  getReadinessTimeoutMs,
  getRuntimeMetricsIntervalMs,
  getSlowRequestThresholdMs,
  getTrustProxySetting,
  isDatabaseQueryMetricsEnabled,
  isPerformanceHeadersEnabled,
  isRateLimitEnabled,
  isRuntimeMetricsEnabled,
  getNotificationDispatchBatchSize,
  getNotificationWorkerIdleMaxMs,
  getNotificationMaxDeliveryAttempts,
  getNotificationWorkerIntervalMs,
  getOutboxDispatchBatchSize,
  getOutboxDispatchConcurrency,
  getOutboxLeaseMs,
  getOutboxMaxAttempts,
  getOutboxRetentionDays,
  getMedicalFileDownloadConcurrency,
  getMedicalFileUploadConcurrency,
  getReconciliationConcurrency,
  getReminderDispatchConcurrency,
  shouldLogWorkerNoop,
  validateNotificationWorkerEnvironment,
  validateDatabasePoolBudget,
  validateRuntimeEnvironment,
  validateProductionWorkerTopology,
} = await import("../../src/config/environment.js");
const { configureHttpServer } = await import("../../src/config/httpServer.js");
const {
  getRequestPerformanceSnapshot,
  getSafeRequestPath,
  recordDatabaseQuery,
  runWithRequestPerformance,
} = await import("../../src/observability/requestPerformance.js");
const { resolveQueueRedisUrl } = await import("../../src/queues/redis.js");
const {
  getRedisSecurityWarnings,
  resolveCacheRedisUrl,
  validateProductionRedis,
} = await import("../../src/config/redis.js");
const {
  defaultNotificationPushPreferences,
  isNotificationPushEnabled,
  notificationPreferenceKeyForType,
} = await import("../../src/services/notificationPreference.service.js");
const {
  getPaymentProviderCapabilities,
  getVnpayConfigurationStatus,
} = await import("../../src/services/paymentProviders/index.js");
const { assertSafeTestDatabase, buildIntegrationEnvironment } = await import(
  "../support/testDatabase.js"
);
const { updateHomePageConfigSchema } = await import(
  "../../src/validations/siteConfig.validation.js"
);

const productionRedisEnvironment = {
  REDIS_URL: "rediss://api-user:api-pass@cache.example.test:6380",
  QUEUE_REDIS_URL: "rediss://queue-user:queue-pass@queue.example.test:6380",
};

let http: Awaited<ReturnType<typeof startHttpServer>>;

before(async () => {
  http = await startHttpServer(
    createApp({
      requestLogging: false,
      slowRequestLogging: false,
      readinessCheck: async () => true,
    }),
  );
});

after(async () => {
  await http.close();
});

test("dashboard keeps session cookies on temporary auth failures", async (t) => {
  const { default: authSessions } = await import("../../src/services/authSession.service.js");
  const { default: dashboardAuth } = await import("../../src/services/dashboardAuth.service.js");
  const { generateDashboardAccessToken } = await import("../../src/utils/jwt.js");
  const { AppError } = await import("../../src/utils/appError.js");
  const unavailable = () => { throw new Error("Database unavailable"); };
  t.mock.method(authSessions, "getActiveDashboardIdentity", unavailable);
  const refresh = t.mock.method(dashboardAuth, "refreshSession", unavailable);
  const token = generateDashboardAccessToken(
    { userId: "test-staff", role: "STAFF", sessionId: "test-session" },
    "5m",
  );
  const me = await http.request("/api/v1/auth/dashboard/me", {
    headers: { Cookie: `dashboard_token=${token}` },
  });
  assert.equal(me.status, 500);

  const refreshRequest = () => http.request("/api/v1/auth/dashboard/refresh", {
    method: "POST",
    headers: { Cookie: "dashboard_refresh_token=test", "X-Hospital-Dashboard-Request": "1" },
  });
  const temporary = await refreshRequest();
  assert.equal(temporary.status, 500);
  assert.deepEqual(temporary.headers.getSetCookie(), []);

  refresh.mock.mockImplementation(() => { throw new AppError("Phiên đã hết hạn", 401); });
  const expired = await refreshRequest();
  assert.equal(expired.status, 401);
  const cookies = expired.headers.getSetCookie();
  assert.ok(cookies.some((cookie) => cookie.startsWith("dashboard_token=;")));
  assert.ok(cookies.some((cookie) => cookie.startsWith("dashboard_refresh_token=;")));
});

test("health routes can be imported without opening the production port", async () => {
  const root = await http.request("/");
  const health = await http.request("/health");
  const ready = await http.request("/ready");

  assert.equal(root.status, 200);
  assert.equal(root.body.status, "Medical Booking API Running...");
  assert.equal(health.status, 200);
  assert.equal(health.body.status, "ok");
  assert.equal(health.headers.get("x-powered-by"), null);
  assert.match(health.headers.get("x-request-id") || "", /^[0-9a-f-]{36}$/);
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, "ready");
  assert.deepEqual(ready.body.checks, {
    database: "up",
    redis: "not_configured",
    queueRedis: "not_configured",
  });
});

test("readiness returns 503 without changing the liveness contract", async () => {
  const unavailable = await startHttpServer(
    createApp({
      requestLogging: false,
      slowRequestLogging: false,
      readinessCheck: async () => false,
    }),
  );

  try {
    assert.equal((await unavailable.request("/health")).status, 200);
    const ready = await unavailable.request("/ready");
    assert.equal(ready.status, 503);
    assert.equal(ready.body.status, "not_ready");
  } finally {
    await unavailable.close();
  }
});

test("local performance headers can be enabled without exposing database metrics", async () => {
  const performanceHttp = await startHttpServer(
    createApp({
      requestLogging: false,
      slowRequestLogging: true,
      performanceHeaders: true,
      queryMetricsEnabled: false,
      slowRequestThresholdMs: 60_000,
    }),
  );

  try {
    const response = await performanceHttp.request("/health");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("server-timing") || "", /^app;dur=\d/);
    assert.equal(response.headers.get("x-database-query-count"), null);
  } finally {
    await performanceHttp.close();
  }
});

test("large API responses are compressed but downloadable content is left intact", async () => {
  const compressionApp = express();
  compressionApp.use(responseCompression);
  compressionApp.get("/json", (_req, res) => {
    res.json({ value: "x".repeat(4_096) });
  });
  compressionApp.get("/download", (_req, res) => {
    res.setHeader("Content-Disposition", 'attachment; filename="report.txt"');
    res.type("text/plain").send("x".repeat(4_096));
  });
  compressionApp.get("/no-transform", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-transform");
    res.json({ value: "x".repeat(4_096) });
  });
  const compressionHttp = await startHttpServer(compressionApp);

  try {
    const compressed = await compressionHttp.request("/json");
    assert.equal(compressed.status, 200);
    assert.equal(compressed.headers.get("content-encoding"), "gzip");
    assert.equal(compressed.body.value.length, 4_096);

    const download = await compressionHttp.request("/download");
    assert.equal(download.headers.get("content-encoding"), null);
    assert.match(download.headers.get("content-disposition") || "", /report\.txt/);

    const noTransform = await compressionHttp.request("/no-transform");
    assert.equal(noTransform.headers.get("content-encoding"), null);
  } finally {
    await compressionHttp.close();
  }
});

test("unknown routes preserve the error envelope", async () => {
  const response = await http.request("/api/v1/phase-0-not-found");

  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.code, "ROUTE_NOT_FOUND");
  assert.equal(response.body.message, "Không tìm thấy đường dẫn này.");
  assert.equal(typeof response.body.requestId, "string");
  assert.deepEqual(response.body.errors, []);
});

test("thân yêu cầu hỏng hoặc quá lớn: báo bằng tiếng Việt, không lộ câu của thư viện", async () => {
  for (const [body, status, message] of [
    ["{hỏng", 400, "Yêu cầu gửi lên không đúng định dạng."],
    [JSON.stringify({ note: "a".repeat(3_000_000) }), 413, "Nội dung gửi lên quá lớn."],
  ] as const) {
    const response = await fetch(`${http.baseUrl}/api/v1/appointments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    assert.equal(response.status, status);
    assert.equal(((await response.json()) as { message: string }).message, message);
  }
});

test("only /api/v1 is mounted and validation keeps its envelope", async () => {
  assert.equal((await http.request("/api/appointments")).status, 404);

  const response = await http.request("/api/v1/appointments", {
    method: "POST",
    body: {},
  });
  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.code, "VALIDATION_ERROR");
  assert.equal(typeof response.body.requestId, "string");
  assert.equal(response.body.message, "Dữ liệu không hợp lệ");
  assert.ok(Array.isArray(response.body.errors));
  assert.ok(response.body.errors.length > 0);
});

test("home page configuration stays bounded and requires dashboard authentication", async () => {
  assert.equal(
    updateHomePageConfigSchema.safeParse({
      sections: { doctors: { enabled: true, limit: 3 } },
    }).success,
    true,
  );
  assert.equal(
    updateHomePageConfigSchema.safeParse({
      sections: { doctors: { limit: 50 } },
    }).success,
    false,
  );
  assert.equal(
    updateHomePageConfigSchema.safeParse({
      announcement: { ctaHref: "", message: "" },
    }).success,
    false,
  );

  for (const method of ["GET", "PATCH"] as const) {
    const response = await http.request("/api/v1/dashboard/homepage-config", {
      method,
      ...(method === "PATCH" ? { body: {} } : {}),
    });
    assert.equal(response.status, 401);
  }
});

test("production startup rejects missing, weak or debug OTP secrets", () => {
  assert.throws(
    () => validateRuntimeEnvironment({ NODE_ENV: "production" }),
    /JWT_SECRET is required/,
  );
  assert.throws(
    () =>
      validateRuntimeEnvironment({
        NODE_ENV: "production",
        JWT_SECRET: "short",
        OTP_SECRET: "also-short",
      }),
    /JWT_SECRET must contain at least 32 characters/,
  );
  assert.throws(
    () =>
      validateRuntimeEnvironment({
        NODE_ENV: "production",
        JWT_SECRET: "j".repeat(32),
        OTP_SECRET: "o".repeat(32),
        OTP_DEBUG_ENABLED: "true",
      }),
    /OTP_DEBUG_ENABLED must be disabled/,
  );
  assert.throws(
    () =>
      validateRuntimeEnvironment({
        NODE_ENV: "production",
        JWT_SECRET: "j".repeat(32),
        OTP_SECRET: "o".repeat(32),
        OTP_DEBUG_ENABLED: "false",
        DEMO_OTP_PHONES: "0912345678",
        DATABASE_URL: "postgresql://production.example.test/hospital",
        FRONTEND_URLS: "https://hospital.example.test",
        INLINE_WORKERS: "otp,appointments,notifications,payments",
        ...productionRedisEnvironment,
      }),
    /DEMO_OTP_PHONES must not be configured in production/,
  );
  assert.doesNotThrow(() =>
    validateRuntimeEnvironment({
      NODE_ENV: "production",
      JWT_SECRET: "j".repeat(32),
      OTP_SECRET: "o".repeat(32),
      OTP_DEBUG_ENABLED: "false",
      DATABASE_URL: "postgresql://production.example.test/hospital",
      FRONTEND_URLS: "https://hospital.example.test",
      INLINE_WORKERS: "otp,appointments,notifications,payments",
      ...productionRedisEnvironment,
    }),
  );
});

test("production startup rejects unsafe data and browser configuration", () => {
  const validProduction = {
    NODE_ENV: "production",
    JWT_SECRET: "j".repeat(32),
    OTP_SECRET: "o".repeat(32),
    OTP_DEBUG_ENABLED: "false",
    DATABASE_URL: "postgresql://production.example.test/hospital",
    FRONTEND_URLS: "https://hospital.example.test",
    INLINE_WORKERS: "otp,appointments,notifications,payments",
    ...productionRedisEnvironment,
  };

  assert.throws(
    () =>
      validateRuntimeEnvironment({
        ...validProduction,
        RATE_LIMIT_ENABLED: "false",
      }),
    /RATE_LIMIT_ENABLED must not be disabled in production/,
  );

  assert.throws(
    () =>
      validateRuntimeEnvironment({
        ...validProduction,
        TEST_DATABASE_URL: validProduction.DATABASE_URL,
      }),
    /TEST_DATABASE_URL must not equal DATABASE_URL/,
  );
  assert.throws(
    () =>
      validateRuntimeEnvironment({
        ...validProduction,
        FRONTEND_URLS: "http:\/\/hospital.example.test",
      }),
    /must be HTTPS origins/,
  );
  assert.throws(
    () =>
      validateRuntimeEnvironment({
        ...validProduction,
        TRUST_PROXY_HOPS: "unlimited",
      }),
    /TRUST_PROXY_HOPS must be an integer from 0 to 10/,
  );
});

test("proxy trust follows the deployment topology and stays bounded", async () => {
  assert.equal(getTrustProxySetting({ NODE_ENV: "test" }), false);
  assert.equal(getTrustProxySetting({ NODE_ENV: "development" }), false);
  assert.equal(getTrustProxySetting({ NODE_ENV: "production" }), 1);
  assert.equal(getTrustProxySetting({ RENDER: "true" }), 1);
  assert.equal(getTrustProxySetting({ TRUST_PROXY_HOPS: "0" }), false);
  assert.equal(getTrustProxySetting({ TRUST_PROXY_HOPS: "2" }), 2);

  const directApp = createApp({
    requestLogging: false,
    slowRequestLogging: false,
  });
  assert.equal(directApp.get("trust proxy"), false);

  const ipApp = (trustProxy: number | false) => {
    const app = express();
    app.set("trust proxy", trustProxy);
    app.get("/", (req, res) => res.json({ ip: req.ip }));
    return app;
  };
  const directHttp = await startHttpServer(ipApp(false));
  const proxiedHttp = await startHttpServer(ipApp(1));
  const spoofedHeaders = { "x-forwarded-for": "203.0.113.10" };

  try {
    const direct = await directHttp.request("/", { headers: spoofedHeaders });
    const proxied = await proxiedHttp.request("/", { headers: spoofedHeaders });
    assert.notEqual(direct.body.ip, "203.0.113.10");
    assert.equal(proxied.body.ip, "203.0.113.10");
  } finally {
    await Promise.all([directHttp.close(), proxiedHttp.close()]);
  }
});

test("rate limiting cannot be disabled in production", () => {
  assert.equal(
    isRateLimitEnabled({ NODE_ENV: "production", RATE_LIMIT_ENABLED: "false" }),
    true,
  );
  assert.equal(
    isRateLimitEnabled({ RENDER: "true", RATE_LIMIT_ENABLED: "false" }),
    true,
  );
  assert.equal(
    isRateLimitEnabled({ NODE_ENV: "test", RATE_LIMIT_ENABLED: "false" }),
    false,
  );
});

test("production startup requires complete HTTPS VNPay configuration when enabled", () => {
  const validProduction = {
    NODE_ENV: "production",
    JWT_SECRET: "j".repeat(32),
    OTP_SECRET: "o".repeat(32),
    DATABASE_URL: "postgresql://production.example.test/hospital",
    FRONTEND_URLS: "https://hospital.example.test",
    PAYMENT_VNPAY_ENABLED: "true",
    INLINE_WORKERS: "otp,appointments,notifications,payments",
    ...productionRedisEnvironment,
  };

  assert.throws(
    () => validateRuntimeEnvironment(validProduction),
    /VNPAY_TMN_CODE is required/,
  );
  assert.throws(
    () =>
      validateRuntimeEnvironment({
        ...validProduction,
        VNPAY_TMN_CODE: "TESTTMN1",
        VNPAY_HASH_SECRET: "s".repeat(32),
        VNPAY_RETURN_URL: "http://api.example.test/api/v1/payments/vnpay/return",
      }),
    /VNPAY_RETURN_URL must be a valid HTTPS URL/,
  );
  assert.doesNotThrow(() =>
    validateRuntimeEnvironment({
      ...validProduction,
      VNPAY_TMN_CODE: "TESTTMN1",
      VNPAY_HASH_SECRET: "s".repeat(32),
      VNPAY_RETURN_URL: "https://api.example.test/api/v1/payments/vnpay/return",
    }),
  );
});

test("VNPay capability needs both feature flag and complete credentials", () => {
  assert.deepEqual(getVnpayConfigurationStatus({}), {
    enabled: false,
    configured: false,
    missing: ["VNPAY_TMN_CODE", "VNPAY_HASH_SECRET", "VNPAY_RETURN_URL"],
  });

  const keys = [
    "PAYMENT_VNPAY_ENABLED",
    "VNPAY_TMN_CODE",
    "VNPAY_HASH_SECRET",
    "VNPAY_RETURN_URL",
  ] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.VNPAY_TMN_CODE = "TESTTMN1";
    process.env.VNPAY_HASH_SECRET = "s".repeat(32);
    process.env.VNPAY_RETURN_URL = "https://api.example.test/api/v1/payments/vnpay/return";

    // Credentials alone do not advertise the provider.
    process.env.PAYMENT_VNPAY_ENABLED = "false";
    assert.deepEqual(getPaymentProviderCapabilities().providers, []);

    process.env.PAYMENT_VNPAY_ENABLED = "true";
    assert.deepEqual(
      getPaymentProviderCapabilities().providers.map((item) => item.provider),
      ["VNPAY"],
    );

    // The flag alone is not enough either.
    delete process.env.VNPAY_HASH_SECRET;
    assert.deepEqual(getPaymentProviderCapabilities().providers, []);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("production notification worker requires one Firebase credential", () => {
  const validProduction = {
    NODE_ENV: "production",
    JWT_SECRET: "j".repeat(32),
    OTP_SECRET: "o".repeat(32),
    DATABASE_URL: "postgresql://production.example.test/hospital",
    FRONTEND_URLS: "https://hospital.example.test",
    FIREBASE_PROJECT_ID: "hospital-production",
    INLINE_WORKERS: "otp,appointments,notifications,payments",
    ...productionRedisEnvironment,
  };

  assert.throws(
    () => validateNotificationWorkerEnvironment(validProduction),
    /Firebase Admin credential is required/,
  );
  assert.doesNotThrow(() =>
    validateNotificationWorkerEnvironment({
      ...validProduction,
      FIREBASE_SERVICE_ACCOUNT_BASE64: "encoded-secret",
    }),
  );
  assert.throws(
    () =>
      validateNotificationWorkerEnvironment({
        ...validProduction,
        FIREBASE_SERVICE_ACCOUNT_BASE64: "encoded-secret",
        GOOGLE_APPLICATION_CREDENTIALS: "C:\\secrets\\firebase.json",
      }),
    /only one Firebase Admin credential method/,
  );
});

test("production requires exactly one complete inline worker topology", () => {
  assert.doesNotThrow(() =>
    validateProductionWorkerTopology({
      NODE_ENV: "production",
      INLINE_WORKERS: "notifications,otp,payments,appointments",
    }),
  );
  assert.throws(
    () =>
      validateProductionWorkerTopology({
        NODE_ENV: "production",
        INLINE_WORKERS: "otp,appointments,notifications",
      }),
    /requires exactly INLINE_WORKERS=otp,appointments,notifications,payments/,
  );
  assert.throws(
    () =>
      validateProductionWorkerTopology({
        NODE_ENV: "production",
        INLINE_WORKERS: "otp,appointments,notifications,payments,other",
      }),
    /requires exactly INLINE_WORKERS=otp,appointments,notifications,payments/,
  );
  assert.doesNotThrow(() =>
    validateProductionWorkerTopology({
      NODE_ENV: "development",
      INLINE_WORKERS: "otp",
    }),
  );
});

test("outbox limits stay bounded", () => {
  assert.equal(getOutboxDispatchBatchSize({}), 50);
  assert.equal(getOutboxDispatchBatchSize({ OUTBOX_DISPATCH_BATCH_SIZE: "500" }), 200);
  assert.equal(getOutboxDispatchConcurrency({}), 4);
  assert.equal(getOutboxDispatchConcurrency({ OUTBOX_DISPATCH_CONCURRENCY: "16" }), 16);
  assert.equal(getOutboxMaxAttempts({}), 8);
  assert.equal(getOutboxMaxAttempts({ OUTBOX_MAX_ATTEMPTS: "21" }), 20);
  assert.equal(getOutboxLeaseMs({}), 60_000);
  assert.equal(getOutboxLeaseMs({ OUTBOX_LEASE_MS: "9999" }), 10_000);
  assert.equal(getOutboxRetentionDays({}), 30);
  assert.equal(getOutboxRetentionDays({ OUTBOX_RETENTION_DAYS: "365" }), 365);
});

test("notification delivery attempts use a safe positive limit", () => {
  assert.equal(getNotificationMaxDeliveryAttempts({}), 8);
  assert.equal(
    getNotificationMaxDeliveryAttempts({
      NOTIFICATION_MAX_DELIVERY_ATTEMPTS: "3",
    }),
    3,
  );
  assert.equal(
    getNotificationMaxDeliveryAttempts({
      NOTIFICATION_MAX_DELIVERY_ATTEMPTS: "0",
    }),
    8,
  );
});

test("database transaction limits stay bounded for remote development databases", () => {
  assert.equal(getDatabaseTransactionTimeoutMs({}), 15_000);
  assert.equal(getDatabaseTransactionMaxWaitMs({}), 5_000);
  assert.equal(
    getDatabaseTransactionTimeoutMs({ DATABASE_TRANSACTION_TIMEOUT_MS: "0" }),
    15_000,
  );
  assert.equal(
    getDatabaseTransactionTimeoutMs({ DATABASE_TRANSACTION_TIMEOUT_MS: "60000" }),
    30_000,
  );
  assert.equal(
    getDatabaseTransactionMaxWaitMs({ DATABASE_TRANSACTION_MAX_WAIT_MS: "60000" }),
    15_000,
  );
});

test("database pool sizing respects the total API and worker replica budget", () => {
  assert.deepEqual(getDatabasePoolBudget({}), {
    apiReplicas: 1,
    workerReplicas: 0,
    processCount: 1,
    poolSize: 10,
    reserve: 3,
    totalBudget: 15,
    plannedConnections: 13,
  });
  assert.equal(
    getDatabasePoolSize({
      DATABASE_TOTAL_CONNECTION_BUDGET: "30",
      DATABASE_CONNECTION_RESERVE: "6",
      DATABASE_API_REPLICA_COUNT: "2",
      DATABASE_WORKER_REPLICA_COUNT: "4",
    }),
    4,
  );
  assert.throws(
    () =>
      validateDatabasePoolBudget({
        DATABASE_TOTAL_CONNECTION_BUDGET: "10",
        DATABASE_CONNECTION_RESERVE: "1",
        DATABASE_API_REPLICA_COUNT: "1",
        DATABASE_WORKER_REPLICA_COUNT: "1",
        DATABASE_POOL_SIZE: "6",
      }),
    /needs 13 connections.*is 10/,
  );
  assert.equal(
    getDatabasePoolConnectionTimeoutMs({
      DATABASE_POOL_CONNECTION_TIMEOUT_MS: "99999",
    }),
    30_000,
  );
  assert.equal(
    getDatabasePoolIdleTimeoutMs({ DATABASE_POOL_IDLE_TIMEOUT_MS: "1" }),
    5_000,
  );
});

test("runtime metrics default to production and use a bounded interval", () => {
  assert.equal(isRuntimeMetricsEnabled({ NODE_ENV: "test" }), false);
  assert.equal(isRuntimeMetricsEnabled({ NODE_ENV: "production" }), true);
  assert.equal(
    isRuntimeMetricsEnabled({
      NODE_ENV: "production",
      RUNTIME_METRICS_ENABLED: "false",
    }),
    false,
  );
  assert.equal(
    getRuntimeMetricsIntervalMs({ RUNTIME_METRICS_INTERVAL_MS: "1" }),
    15_000,
  );
  assert.equal(
    getRuntimeMetricsIntervalMs({ RUNTIME_METRICS_INTERVAL_MS: "9999999" }),
    15 * 60_000,
  );
});

test("readiness settings stay short and bounded", () => {
  assert.equal(getReadinessTimeoutMs({}), 2_000);
  assert.equal(getReadinessCacheMs({}), 5_000);
  assert.equal(getReadinessTimeoutMs({ READINESS_TIMEOUT_MS: "0" }), 2_000);
  assert.equal(getReadinessTimeoutMs({ READINESS_TIMEOUT_MS: "99999" }), 5_000);
  assert.equal(getReadinessCacheMs({ READINESS_CACHE_MS: "99999" }), 30_000);
});

test("HTTP server limits stay bounded and headers cannot outlive the request", () => {
  assert.equal(
    getHttpRequestTimeoutMs({ HTTP_REQUEST_TIMEOUT_MS: "0" }),
    120_000,
  );
  assert.equal(
    getHttpRequestTimeoutMs({ HTTP_REQUEST_TIMEOUT_MS: "999999" }),
    300_000,
  );
  assert.equal(
    getHttpHeadersTimeoutMs({ HTTP_HEADERS_TIMEOUT_MS: "1" }),
    5_000,
  );
  assert.equal(
    getHttpKeepAliveTimeoutMs({ HTTP_KEEP_ALIVE_TIMEOUT_MS: "999999" }),
    30_000,
  );
  assert.equal(
    getHttpMaxRequestsPerSocket({ HTTP_MAX_REQUESTS_PER_SOCKET: "1" }),
    100,
  );

  const server = {
    requestTimeout: 0,
    headersTimeout: 0,
    keepAliveTimeout: 0,
    maxRequestsPerSocket: 0,
  };
  configureHttpServer(server, {
    HTTP_REQUEST_TIMEOUT_MS: "10000",
    HTTP_HEADERS_TIMEOUT_MS: "60000",
    HTTP_KEEP_ALIVE_TIMEOUT_MS: "2500",
    HTTP_MAX_REQUESTS_PER_SOCKET: "250",
  });

  assert.deepEqual(server, {
    requestTimeout: 10_000,
    headersTimeout: 10_000,
    keepAliveTimeout: 2_500,
    maxRequestsPerSocket: 250,
  });
});

test("performance settings are opt-in and bounded", () => {
  assert.equal(getSlowRequestThresholdMs({}), 500);
  assert.equal(getSlowRequestThresholdMs({ SLOW_REQUEST_THRESHOLD_MS: "0" }), 500);
  assert.equal(
    getSlowRequestThresholdMs({ SLOW_REQUEST_THRESHOLD_MS: "999999" }),
    60_000,
  );
  assert.equal(isDatabaseQueryMetricsEnabled({}), false);
  assert.equal(
    isDatabaseQueryMetricsEnabled({ DATABASE_QUERY_METRICS_ENABLED: "true" }),
    true,
  );
  assert.equal(isPerformanceHeadersEnabled({}), false);
  assert.equal(
    isPerformanceHeadersEnabled({ PERFORMANCE_HEADERS_ENABLED: "1" }),
    true,
  );
});

test("performance telemetry does not expose query values or path identifiers", () => {
  assert.equal(
    getSafeRequestPath(
      "/api/v1/me/appointments/8a66f807-7f47-42b2-8332-98ca89d81377?phone=0912345678",
    ),
    "/api/v1/me/appointments/:id",
  );
  assert.equal(
    getSafeRequestPath("/api/v1/appointments/HB-8492?keyword=dau%20bung"),
    "/api/v1/appointments/:id",
  );

  runWithRequestPerformance("request-test", () => {
    recordDatabaseQuery(12.5);
    recordDatabaseQuery(7.5);
    const snapshot = getRequestPerformanceSnapshot();

    assert.equal(snapshot?.requestId, "request-test");
    assert.equal(snapshot?.databaseQueryCount, 2);
    assert.equal(snapshot?.databaseDurationMs, 20);
  });
});

test("notification worker settings reject unsafe interval and batch values", () => {
  assert.equal(getNotificationWorkerIntervalMs({}), 15_000);
  assert.equal(
    getNotificationWorkerIntervalMs({ NOTIFICATION_WORKER_INTERVAL_MS: "abc" }),
    15_000,
  );
  assert.equal(
    getNotificationWorkerIntervalMs({ NOTIFICATION_WORKER_INTERVAL_MS: "100" }),
    5_000,
  );
  assert.equal(getNotificationDispatchBatchSize({}), 100);
  assert.equal(
    getNotificationDispatchBatchSize({ NOTIFICATION_DISPATCH_BATCH_SIZE: "0" }),
    100,
  );
  assert.equal(
    getNotificationDispatchBatchSize({ NOTIFICATION_DISPATCH_BATCH_SIZE: "1000" }),
    500,
  );
});

test("I/O and batch concurrency settings have conservative bounded defaults", () => {
  assert.equal(getMedicalFileUploadConcurrency({}), 2);
  assert.equal(
    getMedicalFileUploadConcurrency({ MEDICAL_FILE_UPLOAD_CONCURRENCY: "99" }),
    16,
  );
  assert.equal(getMedicalFileDownloadConcurrency({}), 8);
  assert.equal(
    getMedicalFileDownloadConcurrency({
      MEDICAL_FILE_DOWNLOAD_CONCURRENCY: "999",
    }),
    64,
  );
  assert.equal(getNotificationWorkerIdleMaxMs({}), 60_000);
  assert.equal(getNotificationWorkerIdleMaxMs({ NOTIFICATION_WORKER_IDLE_MAX_MS: "1" }), 5_000);
  assert.equal(getNotificationWorkerIdleMaxMs({ NOTIFICATION_WORKER_IDLE_MAX_MS: "120000" }), 120_000);
  assert.equal(
    getReminderDispatchConcurrency({ REMINDER_DISPATCH_CONCURRENCY: "99" }),
    16,
  );
  assert.equal(
    getReconciliationConcurrency({ RECONCILIATION_CONCURRENCY: "99" }),
    16,
  );
});

test("appointment reminder lead time uses a safe positive default", () => {
  assert.equal(getAppointmentReminderLeadMinutes({}), 120);
  assert.equal(
    getAppointmentReminderLeadMinutes({
      APPOINTMENT_REMINDER_LEAD_MINUTES: "1440",
    }),
    1440,
  );
  assert.equal(
    getAppointmentReminderLeadMinutes({
      APPOINTMENT_REMINDER_LEAD_MINUTES: "0",
    }),
    120,
  );
});

test("notification preference categories only control push delivery", () => {
  assert.equal(
    notificationPreferenceKeyForType("APPOINTMENT_REMINDER"),
    "appointmentRemindersPush",
  );
  assert.equal(
    notificationPreferenceKeyForType("MEDICAL_RESULT_PUBLISHED"),
    "medicalResultsPush",
  );
  assert.equal(
    notificationPreferenceKeyForType("PRESCRIPTION_ISSUED"),
    "prescriptionsPush",
  );
  assert.equal(
    notificationPreferenceKeyForType("PAYMENT_REFUNDED"),
    "billingPush",
  );
  assert.equal(
    notificationPreferenceKeyForType("APPOINTMENT_CANCELLED"),
    "appointmentUpdatesPush",
  );
  assert.equal(
    isNotificationPushEnabled(
      "APPOINTMENT_REMINDER",
      {
        ...defaultNotificationPushPreferences,
        appointmentRemindersPush: false,
      },
    ),
    false,
  );
  assert.equal(
    isNotificationPushEnabled("APPOINTMENT_REMINDER", null),
    true,
  );
});

test("queue Redis prefers its dedicated connection and keeps the legacy fallback", () => {
  assert.equal(
    resolveQueueRedisUrl({
      QUEUE_REDIS_URL: "rediss://queue.example.test:6380",
      REDIS_URL: "rediss://legacy.example.test:6380",
    }),
    "rediss://queue.example.test:6380",
  );
  assert.equal(
    resolveQueueRedisUrl({ REDIS_URL: "redis://127.0.0.1:6379" }),
    "redis://127.0.0.1:6379",
  );
  assert.equal(
    resolveCacheRedisUrl({
      QUEUE_REDIS_URL: "rediss://queue.example.test:6380",
      REDIS_URL: "rediss://api.example.test:6380",
    }),
    "rediss://api.example.test:6380",
  );
});

test("production Redis security distinguishes TLS, private network and ACL users", () => {
  assert.deepEqual(
    getRedisSecurityWarnings({
      REDIS_URL: "rediss://api-user:api-pass@redis.example.test:6380",
      QUEUE_REDIS_URL: "rediss://queue-user:queue-pass@redis.example.test:6380",
    }),
    [],
  );

  const shared = {
    REDIS_URL: "redis://shared@redis.example.test:6379",
  };
  assert.ok(
    getRedisSecurityWarnings(shared).some((warning) =>
      warning.includes("rediss://"),
    ),
  );
  assert.ok(
    getRedisSecurityWarnings(shared).some((warning) => warning.includes("ACL")),
  );
  assert.throws(
    () =>
      validateProductionRedis({
        ...shared,
        REDIS_PRIVATE_NETWORK: "true",
        REDIS_SECURITY_MODE: "warn",
      }),
    /warn is not allowed in production/,
  );
  assert.throws(
    () => validateProductionRedis({ ...shared, REDIS_SECURITY_MODE: "strict" }),
    /Unsafe Redis production configuration/,
  );
  assert.throws(
    () => validateProductionRedis(shared),
    /Unsafe Redis production configuration/,
  );
});

test("worker no-op logs stay opt-in", () => {
  assert.equal(shouldLogWorkerNoop({}), false);
  assert.equal(shouldLogWorkerNoop({ WORKER_LOG_NOOP: "true" }), true);
});

test("integration safety rejects an unmarked database without an override", () => {
  const previousTestUrl = process.env.TEST_DATABASE_URL;
  const previousLegacyOverride = process.env.TEST_DATABASE_DESTRUCTIVE_OK;

  try {
    process.env.TEST_DATABASE_URL =
      "postgresql://phase0:phase0@127.0.0.1:5432/postgres";
    process.env.TEST_DATABASE_DESTRUCTIVE_OK =
      "I_UNDERSTAND_TEST_DATA_WILL_BE_DELETED";

    assert.throws(
      () => assertSafeTestDatabase(),
      /There is no override for an unmarked database/,
    );
  } finally {
    if (previousTestUrl === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = previousTestUrl;

    if (previousLegacyOverride === undefined) {
      delete process.env.TEST_DATABASE_DESTRUCTIVE_OK;
    } else {
      process.env.TEST_DATABASE_DESTRUCTIVE_OK = previousLegacyOverride;
    }
  }
});

test("integration safety accepts and forwards an isolated test schema", () => {
  const previousTestUrl = process.env.TEST_DATABASE_URL;

  try {
    const isolatedUrl =
      "postgresql://phase0:phase0@127.0.0.1:5432/postgres?schema=hospital_booking_test";
    process.env.TEST_DATABASE_URL = isolatedUrl;

    assert.equal(assertSafeTestDatabase(), isolatedUrl);
    assert.equal(buildIntegrationEnvironment().DATABASE_URL, isolatedUrl);
  } finally {
    if (previousTestUrl === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = previousTestUrl;
  }
});
