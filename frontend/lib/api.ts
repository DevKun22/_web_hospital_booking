import type { ApiEnvelope } from "@/lib/api-envelope";
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/v1";

export const AUTH_EXPIRED_EVENT = "hospital-dashboard:auth-expired";
const DASHBOARD_REQUEST_HEADER = "X-Hospital-Dashboard-Request";

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  suppressAuthExpired?: boolean;
};

const buildUrl = (path: string, query?: RequestOptions["query"]) => {
  const url = new URL(`${API_BASE_URL}${path}`);

  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });

  return url.toString();
};

// Địa chỉ đầy đủ của API, dùng cho liên kết mở trong tab mới (cookie đăng nhập đi kèm).
export const apiUrl = (path: string) => buildUrl(path);

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;
  attemptsLeft?: number;

  constructor(
    message: string,
    status: number,
    extra: { code?: string; retryAfterSeconds?: number; attemptsLeft?: number } = {},
  ) {
    super(message);
    this.status = status;
    this.code = extra.code;
    this.retryAfterSeconds = extra.retryAfterSeconds;
    this.attemptsLeft = extra.attemptsLeft;
  }
}

const notifyAuthExpired = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
  }
};

let dashboardRequests = new AbortController();
let refreshPromise: Promise<void> | undefined;
let refreshVersion = 0;

export function cancelDashboardRequests() {
  dashboardRequests.abort();
  dashboardRequests = new AbortController();
  refreshPromise = undefined;
}

const readApiJson = async <T,>(response: Response) =>
  (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

const refreshDashboardSession = (signal: AbortSignal) => {
  if (refreshPromise) return refreshPromise;

  const request = fetch(buildUrl("/auth/dashboard/refresh"), {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      Accept: "application/json",
      [DASHBOARD_REQUEST_HEADER]: "1",
    },
  })
    .then(async (response) => {
      const payload = await readApiJson(response);
      signal.throwIfAborted();
      if (!response.ok || payload?.success !== true) {
        throw new ApiError(
          payload?.message || "Chưa thể làm mới phiên đăng nhập. Vui lòng thử lại.",
          response.status,
          { code: payload?.code, retryAfterSeconds: payload?.retryAfterSeconds },
        );
      }
      refreshVersion += 1;
    })
    .finally(() => {
      if (refreshPromise === request) refreshPromise = undefined;
    });

  refreshPromise = request;
  return request;
};

async function dashboardFetch(url: string, init: RequestInit, suppressAuthExpired = false) {
  const sessionSignal = dashboardRequests.signal;
  const signal = init.signal ? AbortSignal.any([sessionSignal, init.signal]) : sessionSignal;
  const version = refreshVersion;
  const request = () => fetch(url, { ...init, cache: "no-store", signal });
  let response = await request();
  signal.throwIfAborted();
  if (response.status !== 401) return response;

  try {
    if (version === refreshVersion) await refreshDashboardSession(sessionSignal);
  } catch (error) {
    signal.throwIfAborted();
    if (!suppressAuthExpired && error instanceof ApiError && [401, 403].includes(error.status)) {
      notifyAuthExpired();
    }
    throw error;
  }

  signal.throwIfAborted();
  response = await request();
  signal.throwIfAborted();
  if (response.status === 401 && !suppressAuthExpired) notifyAuthExpired();
  return response;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
) {
  const {
    body,
    query,
    headers,
    suppressAuthExpired,
    ...init
  } = options;

  const url = buildUrl(path, query);
  const requestInit: RequestInit = {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...((init.method || "GET").toUpperCase() !== "GET"
        ? { [DASHBOARD_REQUEST_HEADER]: "1" }
        : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
  const isDashboardRequest = typeof window !== "undefined" && (
    path.startsWith("/dashboard/") ||
    path === "/auth/dashboard/me" ||
    path === "/auth/dashboard/change-password"
  );
  const sessionSignal = isDashboardRequest ? dashboardRequests.signal : undefined;
  const response = isDashboardRequest
    ? await dashboardFetch(url, requestInit, suppressAuthExpired)
    : await fetch(url, requestInit);

  const payload = await readApiJson<T>(response);
  // Giữ lỗi 401 gốc của yêu cầu vừa xác nhận hết phiên.
  if (response.status !== 401) sessionSignal?.throwIfAborted();

  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.message || "Không thể kết nối tới máy chủ",
      response.status,
      { code: payload?.code, retryAfterSeconds: payload?.retryAfterSeconds, attemptsLeft: payload?.attemptsLeft },
    );
  }

  return payload?.data as T;
}

/** `path`: ảnh bài viết đi cửa riêng để người soạn bài không cần quyền quản lý nội dung. */
export async function uploadImages(files: File[], folder: string, path = "/uploads/images") {
  const formData = new FormData();

  files.forEach((file) => {
    formData.append("images", file);
  });
  formData.append("folder", folder);

  const sessionSignal = dashboardRequests.signal;
  const response = await dashboardFetch(buildUrl(path), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      [DASHBOARD_REQUEST_HEADER]: "1",
    },
    body: formData,
  });

  const payload = await readApiJson<{
    items: import("@/lib/types").MediaAsset[];
  }>(response);
  if (response.status !== 401) sessionSignal.throwIfAborted();

  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.message || "Không upload được ảnh",
      response.status,
    );
  }

  return payload?.data?.items || [];
}

// Tệp kết quả khám (PDF hoặc ảnh JPG, PNG, WEBP, tối đa 10 MB). Chỉ tài khoản có quyền ghi bệnh án
// (bác sĩ) tải được; tệp được lưu riêng tư và người khám chỉ xem qua cổng của mình.
export async function uploadMedicalFile(file: File) {
  const formData = new FormData();
  formData.append("file", file);

  const sessionSignal = dashboardRequests.signal;
  const response = await dashboardFetch(buildUrl("/uploads/medical-files"), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      [DASHBOARD_REQUEST_HEADER]: "1",
    },
    body: formData,
  });

  const payload = await readApiJson<{
    item: import("@/lib/types").MediaAsset;
  }>(response);
  if (response.status !== 401) sessionSignal.throwIfAborted();

  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.message || "Không tải được tệp kết quả",
      response.status,
    );
  }

  if (!payload?.data?.item) {
    throw new ApiError("Đã tải lên nhưng không nhận được đường dẫn tệp", response.status);
  }
  return payload.data.item;
}

/** Tải nội dung tệp kết quả khám để xem ngay trong trang (cookie dashboard đi kèm). */
export async function fetchMedicalFile(path: string) {
  const sessionSignal = dashboardRequests.signal;
  const response = await dashboardFetch(buildUrl(path), { credentials: "include", headers: { [DASHBOARD_REQUEST_HEADER]: "1" } });
  if (!response.ok) {
    const payload = await readApiJson(response);
    if (response.status !== 401) sessionSignal.throwIfAborted();
    throw new ApiError(payload?.message || "Không tải được tệp", response.status);
  }
  const blob = await response.blob();
  sessionSignal.throwIfAborted();
  return blob;
}

// Tải một báo cáo CSV từ backend (cookie dashboard đi kèm) rồi lưu thành tệp trên máy.
export async function downloadCsv(
  path: string,
  query: Record<string, string | undefined>,
  fallbackName: string,
) {
  const sessionSignal = dashboardRequests.signal;
  const response = await dashboardFetch(buildUrl(path, query), {
    credentials: "include",
    headers: { Accept: "text/csv", [DASHBOARD_REQUEST_HEADER]: "1" },
  });

  if (!response.ok) {
    const payload = await readApiJson(response);
    if (response.status !== 401) sessionSignal.throwIfAborted();
    throw new ApiError(payload?.message || "Không xuất được báo cáo", response.status);
  }

  const disposition = response.headers.get("content-disposition") || "";
  const fileName = disposition.match(/filename="?([^";]+)/i)?.[1] || fallbackName;
  const blob = await response.blob();
  sessionSignal.throwIfAborted();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
