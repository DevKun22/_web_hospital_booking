import { NextResponse } from "next/server";
import { getAuthorizedPatientRequest, patientErrorResponse } from "@/lib/patient-session-server";
import type { PatientPortalOverview } from "@/lib/patient-portal-types";

export async function GET() {
  const { response, payload } = await getAuthorizedPatientRequest<PatientPortalOverview>("/me/overview");
  if (!response.ok) return patientErrorResponse(payload, response.status);
  return NextResponse.json({ success: true, data: payload?.data });
}
