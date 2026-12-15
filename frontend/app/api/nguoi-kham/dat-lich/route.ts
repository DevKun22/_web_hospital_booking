import { NextResponse } from "next/server";
import {
  backendRequest,
  getAuthorizedPatientRequest,
  patientErrorResponse,
} from "@/lib/patient-session-server";
import { PATIENT_REFRESH_REQUIRED } from "@/lib/patient-session-protocol";

// Đặt lịch của người khám ĐÃ đăng nhập trên web: token nằm trong cookie httpOnly nên trình duyệt không tự gắn được vào API.
// Tuyến này gắn token rồi chuyển nguyên văn tới POST /appointments. Máy chủ xác định danh tính từ token:
// đặt cho chính mình thì lịch được xác nhận ngay không cần OTP; đặt cho người thân vẫn có OTP gửi về email chủ tài khoản.
// Khách vãng lai gọi thẳng API để áp dụng giới hạn tần suất theo IP của họ.

const MAX_BODY_BYTES = 64 * 1024;

export async function POST(request: Request) {
  const body = await request.text();
  if (!body || body.length > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, message: "Yêu cầu không hợp lệ." }, { status: 400 });
  }

  let result = await getAuthorizedPatientRequest<unknown>("/appointments", { method: "POST", body });
  if (result.response.status === 401 && result.payload?.code !== PATIENT_REFRESH_REQUIRED) {
    // Phiên không còn làm mới được. Giữ luồng đặt cho bản thân của khách vãng lai.
    result = await backendRequest<unknown>("/appointments", { method: "POST", body });
  }
  if (!result.response.ok) {
    return patientErrorResponse(result.payload, result.response.status);
  }
  return NextResponse.json({ success: true, data: result.payload?.data ?? null });
}
