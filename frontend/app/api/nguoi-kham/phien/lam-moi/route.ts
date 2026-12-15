import { NextResponse } from "next/server";
import { buildWebDeviceName } from "@/lib/device-label";
import {
  backendRequest,
  clearPatientSessionCookies,
  getPatientAccessToken,
  getRefreshToken,
  patientErrorResponse,
  setPatientSessionCookies,
  type PatientSessionTokens,
} from "@/lib/patient-session-server";
import { PATIENT_REFRESH_HEADER } from "@/lib/patient-session-protocol";

const sessionResult = (active: boolean) =>
  NextResponse.json({ success: true, data: { active } }, { headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (request.headers.get(PATIENT_REFRESH_HEADER) !== "1") {
    return patientErrorResponse({ message: "Yêu cầu làm mới phiên không hợp lệ." }, 403);
  }

  // Tab trước có thể vừa đặt cookie mới trong lúc tab này chờ khóa.
  const accessToken = await getPatientAccessToken();
  if (accessToken) {
    const current = await backendRequest<{ id: string }>("/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (current.response.ok && current.payload?.data?.id) return sessionResult(true);
    if (current.response.status !== 401) {
      return patientErrorResponse(current.payload, current.response.ok ? 502 : current.response.status);
    }
  }

  const refreshToken = await getRefreshToken();
  if (!refreshToken) return sessionResult(false);

  const { response, payload } = await backendRequest<PatientSessionTokens>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken, platform: "web", deviceName: buildWebDeviceName(request.headers) }),
  });
  if (response.status === 401 || response.status === 403) {
    const expired = sessionResult(false);
    clearPatientSessionCookies(expired);
    return expired;
  }
  if (!response.ok) return patientErrorResponse(payload, response.status);

  const tokens = payload?.data;
  if (!tokens?.accessToken || !tokens.refreshToken || !Number.isFinite(Date.parse(tokens.refreshExpiresAt))) {
    return patientErrorResponse(null, 502);
  }

  const renewed = sessionResult(true);
  setPatientSessionCookies(renewed, tokens);
  return renewed;
}
