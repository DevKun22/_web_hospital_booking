import { NextResponse } from "next/server";
import { servePatientFile } from "@/lib/patient-file-server";
import { PATIENT_FILE_ID } from "@/lib/patient-session-protocol";

export async function GET(request: Request, { params }: { params: Promise<{ recordId: string }> }) {
  const { recordId } = await params;
  if (!PATIENT_FILE_ID.test(recordId)) return NextResponse.json({ success: false, message: "Mã hồ sơ không hợp lệ." }, { status: 400 });
  return servePatientFile(request, `/me/medical-records/${recordId}/file`, `medical-record-${recordId}`, "Hồ sơ chưa có tệp kết quả.");
}

