import { hideFileSignatures } from "./utils/privateFileUrl.js";
import express from "express";
import cors, { type CorsOptions } from "cors";
import morgan from "morgan";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import {
  getTrustProxySetting,
  isProductionLike,
} from "./config/environment.js";
import { responseCompression } from "./middlewares/responseCompression.middleware.js";

import routes from "./routes/index.js";
import { notFound } from "./middlewares/notFound.middleware.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { rejectNullBytes, refuseNullByteValue } from "./middlewares/nullByte.middleware.js";
import { requestContext } from "./middlewares/requestContext.middleware.js";
import { protectDashboardCookieRequest } from "./middlewares/dashboardCsrf.middleware.js";
import {
  getSafeRequestPath,
  requestPerformance,
} from "./observability/requestPerformance.js";
import {
  checkReadiness,
  type ReadinessReport,
} from "./services/readiness.service.js";
import { getRuntimeConfig } from "./config/runtimeConfig.js";

type CreateAppOptions = {
  requestLogging?: boolean;
  slowRequestLogging?: boolean;
  performanceHeaders?: boolean;
  queryMetricsEnabled?: boolean;
  slowRequestThresholdMs?: number;
  readinessCheck?: () => Promise<boolean | ReadinessReport>;
};

const getAllowedOrigins = (isProduction: boolean) => {
  const { frontendUrls } = getRuntimeConfig().server;
  const defaultFrontendOrigins = isProduction
    ? ""
    : "http://localhost:3000,http://localhost:3001,http://localhost:5173";

  return (
    frontendUrls ||
    defaultFrontendOrigins
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
};

export const createApp = (options: CreateAppOptions = {}) => {
  const app = express();
  app.set("json replacer", hideFileSignatures);
  const isProduction = isProductionLike();
  const allowedOrigins = getAllowedOrigins(isProduction);
  const requestLogging = options.requestLogging ?? true;
  const slowRequestLogging = options.slowRequestLogging ?? true;
  const readinessCheck = options.readinessCheck ?? checkReadiness;

  app.disable("x-powered-by");
  app.set("trust proxy", getTrustProxySetting());
  app.use(requestContext);

  const corsOptions: CorsOptions = {
    credentials: true,
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      const error = new Error(
        "Nguồn truy cập không được CORS cho phép",
      ) as Error & {
        statusCode?: number;
      };
      error.statusCode = 403;
      callback(error);
    },
  };

  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(responseCompression);
  app.use(rejectNullBytes);
  app.use(express.json({ limit: "1mb", reviver: refuseNullByteValue }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  if (requestLogging) {
    morgan.token("safe-url", (req) =>
      getSafeRequestPath((req as express.Request).originalUrl),
    );
    morgan.token(
      "request-id",
      (req) => (req as express.Request).requestId || "unknown",
    );
    const format = isProduction
      ? ':remote-addr [:date[iso]] requestId=:request-id ":method :safe-url HTTP/:http-version" :status :response-time ms :res[content-length]'
      : ':method :safe-url :status :response-time ms requestId=:request-id';
    app.use(morgan(format));
  }

  if (slowRequestLogging) {
    app.use(
      requestPerformance({
        exposeHeaders: options.performanceHeaders,
        queryMetricsEnabled: options.queryMetricsEnabled,
        slowRequestThresholdMs: options.slowRequestThresholdMs,
      }),
    );
  }

  app.use(cookieParser());
  app.use(protectDashboardCookieRequest);

  app.get("/", (_req, res) => {
    res.json({
      status: "Medical Booking API Running...",
      time: new Date().toISOString(),
    });
  });

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      uptime: process.uptime(),
      time: new Date().toISOString(),
    });
  });

  app.get("/ready", async (_req, res) => {
    const result = await readinessCheck();
    const report: ReadinessReport =
      typeof result === "boolean"
        ? {
            ready: result,
            status: result ? "ready" : "not_ready",
            checks: {
              database: result ? "up" : "down",
              redis: "not_configured",
              queueRedis: "not_configured",
            },
          }
        : result;
    res.status(report.ready ? 200 : 503).json({
      status: report.status,
      checks: report.checks,
      time: new Date().toISOString(),
    });
  });

  app.use("/api/v1", routes);

  app.use(notFound);
  app.use(errorMiddleware);

  return app;
};
