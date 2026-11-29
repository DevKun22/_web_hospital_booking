import { NextResponse } from "next/server";
import {
  backendRequest,
  clearPatientSessionCookies,
  getAuthorizedPatientRequest,
  patientErrorResponse,
  setPatientSessionCookies,
} from "@/lib/patient-session-server";

// Đặt lịch của người khám ĐÃ đăng nhập trên web: token nằm trong cookie httpOnly nên trình duyệt không tự gắn được vào API.
// Tuyến này gắn token (làm mới khi hết hạn) rồi chuyển nguyên văn tới POST /appointments. Máy chủ tự xác định danh tính từ token, không tin body:
// đặt cho chính mình thì lịch được xác nhận ngay không cần OTP; đặt cho người thân vẫn có OTP gửi về email chủ tài khoản.
// Khách chưa đăng nhập gọi thẳng API (giới hạn tần suất theo IP của chính họ), không qua đây.

const MAX_BODY_BYTES = 64 * 1024;

export async function POST(request: Request) {
  const body = await request.text();
  if (!body || body.length > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, message: "Yêu cầu không hợp lệ." }, { status: 400 });
  }

  let result = await getAuthorizedPatientRequest<unknown>("/appointments", { method: "POST", body });
  let sessionEnded = false;
  if (result.response.status === 401) {
    // Phiên đã hết hẳn: xóa cookie rồi đặt tiếp như khách (đặt cho người thân sẽ bị máy chủ từ chối kèm lời mời đăng nhập),
    // thay vì báo lỗi token khó hiểu giữa lúc người dùng đang điền biểu mẫu.
    sessionEnded = true;
    result = { ...(await backendRequest<unknown>("/appointments", { method: "POST", body })), rotated: null };
  }
  if (!result.response.ok) {
    const response = patientErrorResponse(result.payload, result.response.status);
    if (sessionEnded) clearPatientSessionCookies(response);
    return response;
  }
  const response = NextResponse.json({ success: true, data: result.payload?.data ?? null });
  if (sessionEnded) clearPatientSessionCookies(response);
  else if (result.rotated) setPatientSessionCookies(response, result.rotated);
  return response;
}
