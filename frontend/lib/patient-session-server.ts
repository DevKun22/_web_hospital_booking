import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { ApiEnvelope } from "@/lib/api-envelope";
import { PATIENT_REFRESH_HEADER, PATIENT_REFRESH_REQUIRED } from "@/lib/patient-session-protocol";

const API_BASE_URL = (
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4000/api/v1"
).replace(/\/$/, "");

const ACCESS_COOKIE = "hb_patient_access";
const REFRESH_COOKIE = "hb_patient_refresh";
const ACCESS_MAX_AGE = 15 * 60;

export type PatientSessionTokens = {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: string;
};

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export async function readJson<T>(response: Response) {
  return (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
}

export function backendUrl(path: string) {
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function fetchBackend(path: string, init: RequestInit = {}) {
  return fetch(backendUrl(path), {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });
}

export async function backendRequest<T>(path: string, init: RequestInit = {}) {
  const response = await fetchBackend(path, init);
  return { response, payload: await readJson<T>(response) };
}

/** Trình duyệt có cookie phiên người khám không (khách chưa từng đăng nhập thì không có, khỏi hỏi máy chủ). */
export async function hasPatientSessionCookie() {
  const cookieStore = await cookies();
  return Boolean(cookieStore.get(ACCESS_COOKIE)?.value || cookieStore.get(REFRESH_COOKIE)?.value);
}

const refreshRequired = () => NextResponse.json(
  { success: false, code: PATIENT_REFRESH_REQUIRED, message: "Cần làm mới phiên đăng nhập." },
  { status: 401, headers: { [PATIENT_REFRESH_HEADER]: "1", "Cache-Control": "no-store" } },
);

// Các yêu cầu đọc và ghi chỉ báo cần làm mới. Cookie chỉ được xoay ở tuyến làm mới riêng.
export async function getAuthorizedPatientResponse(path: string, init: RequestInit = {}) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const canRefresh = Boolean(cookieStore.get(REFRESH_COOKIE)?.value);
  if (!accessToken && canRefresh) return refreshRequired();
  const response = await fetchBackend(path, {
    ...init,
    headers: {
      ...init.headers,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  return response.status === 401 && canRefresh ? refreshRequired() : response;
}

export async function getAuthorizedPatientRequest<T>(path: string, init?: RequestInit) {
  const response = await getAuthorizedPatientResponse(path, init);
  return { response, payload: await readJson<T>(response) };
}

export function setPatientSessionCookies(
  response: NextResponse,
  tokens: PatientSessionTokens,
) {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieOptions,
    maxAge: ACCESS_MAX_AGE,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieOptions,
    expires: new Date(tokens.refreshExpiresAt),
  });
}

export function clearPatientSessionCookies(response: NextResponse) {
  response.cookies.set(ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export async function getRefreshToken() {
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}

export async function getPatientAccessToken() {
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

export function patientErrorResponse(
  payload: ApiEnvelope<unknown> | null,
  status: number,
) {
  return NextResponse.json(
    {
      success: false,
      message: payload?.message || "Không thể xử lý yêu cầu. Vui lòng thử lại.",
      code: payload?.code,
      // Số giây phải chờ (vd. gửi lại OTP) để giao diện đếm ngược đúng với máy chủ.
      ...(payload?.retryAfterSeconds ? { retryAfterSeconds: payload.retryAfterSeconds } : {}),
    },
    { status },
  );
}

