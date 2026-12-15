import { NextResponse } from "next/server";
import {
  getAuthorizedPatientRequest,
  hasPatientSessionCookie,
  patientErrorResponse,
} from "@/lib/patient-session-server";

// Trợ lý Kun cho người khám ĐÃ đăng nhập trên web: token nằm trong cookie httpOnly nên trình duyệt không tự gắn được vào API;
// tuyến này gắn token rồi chuyển tiếp nguyên văn tới /chatbot/message. Khách vãng lai gọi thẳng API
// (giới hạn tần suất theo IP của chính họ), không qua đây. Máy chủ chatbot tự xác định danh tính từ token, không tin body.

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: Request) {
  const body = await request.text();
  if (!body || body.length > MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, message: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  if (!(await hasPatientSessionCookie())) {
    return patientErrorResponse({ message: "Vui lòng đăng nhập." }, 401);
  }

  const result = await getAuthorizedPatientRequest<unknown>("/chatbot/message", { method: "POST", body });
  if (!result.response.ok) {
    return patientErrorResponse(result.payload, result.response.status);
  }
  return NextResponse.json({ success: true, data: result.payload?.data ?? null });
}
