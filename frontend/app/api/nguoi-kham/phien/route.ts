import { NextResponse } from "next/server";
import {
  getAuthorizedPatientRequest,
  hasPatientSessionCookie,
  patientErrorResponse,
} from "@/lib/patient-session-server";
import { PATIENT_REFRESH_REQUIRED } from "@/lib/patient-session-protocol";
import type { PatientUser } from "@/lib/patient-portal-types";

// "Chưa đăng nhập" là trạng thái bình thường của khách, nên trả 200 với `data: null` thay vì 401 (401 làm console trình duyệt đầy lỗi đỏ
// ở mọi trang công khai). Lỗi thật (mạng, máy chủ) vẫn giữ nguyên mã lỗi để giao diện thử lại.
const signedOut = () => NextResponse.json({ success: true, data: null });

export async function GET() {
  if (!(await hasPatientSessionCookie())) return signedOut();
  const result = await getAuthorizedPatientRequest<PatientUser>("/me");
  if (!result.response.ok || !result.payload?.data) {
    if (result.response.status === 401 && result.payload?.code !== PATIENT_REFRESH_REQUIRED) return signedOut();
    return patientErrorResponse(result.payload, result.response.status || 500);
  }
  return NextResponse.json({ success: true, data: result.payload.data });
}

