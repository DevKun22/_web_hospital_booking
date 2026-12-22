import { NextResponse } from "next/server";
import {
  getAuthorizedPatientRequest,
  patientErrorResponse,
} from "@/lib/patient-session-server";
import type {
  PatientAppointment,
  PatientInvoice,
  PatientMedicalRecord,
  PatientPortalOverview,
} from "@/lib/patient-portal-types";

type Envelope<T> = { data?: T; meta?: { total?: number } };

// Chỉ lấy phần trang tổng quan thực sự hiển thị; ba yêu cầu chạy song song.
export async function GET() {
  const results = await Promise.all([
    getAuthorizedPatientRequest<PatientAppointment[]>("/me/appointments?page=1&limit=10"),
    getAuthorizedPatientRequest<PatientMedicalRecord[]>("/me/medical-records?page=1&limit=3"),
    getAuthorizedPatientRequest<PatientInvoice[]>("/me/invoices?page=1&limit=1&status=UNPAID"),
  ]);
  const [appointments, records, invoices] = results;
  const failed = results.find((item) => item.response.status === 401) ?? results.find((item) => !item.response.ok);
  if (failed) return patientErrorResponse(failed.payload, failed.response.status);

  const collection = <T,>(payload: Envelope<T[]> | null) => ({
    items: payload?.data || [],
    total: payload?.meta?.total ?? payload?.data?.length ?? 0,
  });
  const data: PatientPortalOverview = {
    appointments: collection(appointments.payload),
    medicalRecords: collection(records.payload),
    invoices: collection(invoices.payload),
  };
  return NextResponse.json({ success: true, data });
}
