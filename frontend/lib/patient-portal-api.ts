"use client";

import { PATIENT_REFRESH_HEADER, PATIENT_REFRESH_REQUIRED } from "@/lib/patient-session-protocol";

type PortalEnvelope<T> = {
  success?: boolean;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage?: boolean;
    unreadCount?: number;
  };
  message?: string;
  code?: string;
  retryAfterSeconds?: number;
};

export class PatientApiError extends Error {
  status: number;
  code?: string;
  /** Số giây máy chủ yêu cầu chờ trước khi thử lại (vd. gửi lại OTP). */
  retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const PATIENT_API_BASE = "/api/nguoi-kham";
const DEFAULT_ERROR = "Không thể tải dữ liệu. Vui lòng thử lại.";
const SESSION_LOCK = "devkuncare-nguoi-kham-phien";
const sessionCookieWrites = new Set(["/auth/verify-otp", "/auth/logout", "/dat-lich/xac-thuc"]);
let renewal: Promise<boolean> | undefined;

async function fetchPatient<T>(path: string, request: RequestInit) {
  const response = await fetch(`${PATIENT_API_BASE}${path.startsWith("/") ? path : `/${path}`}`, {
    ...request,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(request.body ? { "Content-Type": "application/json" } : {}),
      ...(request.headers || {}),
    },
  });
  const payload = (await response.json().catch(() => null)) as PortalEnvelope<T> | null;
  return { response, payload };
}

export function renewPatientWebSession(): Promise<boolean> {
  if (renewal) return renewal;
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks) {
    return Promise.reject(new PatientApiError("Trình duyệt chưa hỗ trợ làm mới phiên. Vui lòng đăng nhập lại.", 503));
  }
  renewal = Promise.resolve(locks.request(SESSION_LOCK, async () => {
    const { response, payload } = await fetchPatient<{ active: boolean }>("/phien/lam-moi", {
      method: "POST",
      headers: { [PATIENT_REFRESH_HEADER]: "1" },
    });
    if (!response.ok || payload?.success !== true || typeof payload.data?.active !== "boolean") {
      throw new PatientApiError(payload?.message || DEFAULT_ERROR, response.ok ? 502 : response.status, payload?.code, payload?.retryAfterSeconds);
    }
    return payload.data.active;
  })).finally(() => { renewal = undefined; });
  return renewal;
}

// Cửa duy nhất để trình duyệt gọi API người khám. Đăng nhập, đăng xuất và làm mới
// dùng cùng khóa vì cả ba có thể thay đổi cookie phiên của mọi tab.
export async function patientApiRequest<T>(
  path: string,
  init?: RequestInit & { allowEmpty?: boolean },
) {
  const { allowEmpty, ...request } = init || {};
  const send = () => fetchPatient<T>(path, request);
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  let result = locks && sessionCookieWrites.has(path) ? await locks.request(SESSION_LOCK, send) : await send();
  if (result.response.status === 401 && result.payload?.code === PATIENT_REFRESH_REQUIRED) {
    await renewPatientWebSession();
    request.signal?.throwIfAborted();
    result = await send();
  }
  const { response, payload } = result;
  if (response.status === 401 && payload?.code === PATIENT_REFRESH_REQUIRED) {
    throw new PatientApiError("Chưa thể khôi phục phiên đăng nhập. Vui lòng thử lại.", 503, payload.code);
  }
  if (!response.ok || !payload || payload.success === false || (!allowEmpty && payload.data === undefined)) {
    throw new PatientApiError(payload?.message || DEFAULT_ERROR, response.status, payload?.code, payload?.retryAfterSeconds);
  }
  return { data: payload.data as T, meta: payload.meta };
}

export const patientPortalRequest = <T>(path: string, init?: RequestInit) =>
  patientApiRequest<T>(`/portal${path.startsWith("/") ? path : `/${path}`}`, { ...init, allowEmpty: true });
