import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import { getRuntimeConfig } from "../config/runtimeConfig.js";
import { AppError } from "./appError.js";

const getJwtSecret = () => getRuntimeConfig().jwt.secret;
const PATIENT_TOKEN_AUDIENCE = "hospital-patient-api";
const DASHBOARD_TOKEN_AUDIENCE = "hospital-dashboard-api";
const TOKEN_ISSUER = "hospital-booking-api";

export interface TokenPayload extends JwtPayload {
  userId: string;
  role: string;
  sessionId?: string;
  tokenType?: "DASHBOARD_ACCESS" | "PATIENT_ACCESS";
}

export const generateDashboardAccessToken = (
  payload: Omit<TokenPayload, "tokenType"> & { sessionId: string },
  expiresIn: SignOptions["expiresIn"],
) =>
  jwt.sign(
    {
      ...payload,
      tokenType: "DASHBOARD_ACCESS",
    },
    getJwtSecret(),
    {
      expiresIn,
      audience: DASHBOARD_TOKEN_AUDIENCE,
      issuer: TOKEN_ISSUER,
      subject: payload.userId,
    },
  );

export const verifyDashboardAccessToken = (token: string): TokenPayload => {
  const payload = jwt.verify(token, getJwtSecret(), {
    audience: DASHBOARD_TOKEN_AUDIENCE,
    issuer: TOKEN_ISSUER,
    algorithms: ["HS256"],
  }) as TokenPayload;

  if (
    payload.tokenType !== "DASHBOARD_ACCESS" ||
    !payload.sessionId ||
    payload.sub !== payload.userId
  ) {
    throw new AppError("Access token không hợp lệ", 401);
  }

  return payload;
};

export const generatePatientAccessToken = (
  payload: Omit<TokenPayload, "role" | "tokenType"> & {
    sessionId: string;
  },
  expiresIn: SignOptions["expiresIn"],
) =>
  jwt.sign(
    {
      ...payload,
      role: "PATIENT",
      tokenType: "PATIENT_ACCESS",
    },
    getJwtSecret(),
    {
      expiresIn,
      audience: PATIENT_TOKEN_AUDIENCE,
      issuer: TOKEN_ISSUER,
      subject: payload.userId,
    },
  );

export const verifyPatientAccessToken = (token: string): TokenPayload => {
  const payload = jwt.verify(token, getJwtSecret(), {
    audience: PATIENT_TOKEN_AUDIENCE,
    issuer: TOKEN_ISSUER,
    algorithms: ["HS256"],
  }) as TokenPayload;

  if (
    payload.tokenType !== "PATIENT_ACCESS" ||
    payload.role !== "PATIENT" ||
    !payload.sessionId ||
    payload.sub !== payload.userId
  ) {
    throw new AppError("Access token không hợp lệ", 401);
  }

  return payload;
};
