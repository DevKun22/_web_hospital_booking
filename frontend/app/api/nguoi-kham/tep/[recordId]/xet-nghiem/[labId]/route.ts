import { NextResponse } from "next/server";
import { servePatientFile } from "@/lib/patient-file-server";
import { PATIENT_FILE_ID } from "@/lib/patient-session-protocol";

export async function GET(request: Request, { params }: { params: Promise<{ recordId: string; labId: string }> }) {
  const { recordId, labId } = await params;
  if (!PATIENT_FILE_ID.test(recordId) || !PATIENT_FILE_ID.test(labId)) return NextResponse.json({ success: false, message: "Mã tệp không hợp lệ." }, { status: 400 });
  return servePatientFile(request, `/me/medical-records/${recordId}/lab-results/${labId}/file`, `lab-result-${labId}`, "Xét nghiệm chưa có tệp đính kèm.");
}

