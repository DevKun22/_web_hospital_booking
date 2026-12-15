import { notFound } from "next/navigation";
import { PATIENT_FILE_PATH } from "@/lib/patient-session-protocol";
import { OpenPatientFile } from "./open-patient-file";

export default async function OpenFilePage({ searchParams }: { searchParams: Promise<{ tep?: string | string[] }> }) {
  const { tep } = await searchParams;
  if (typeof tep !== "string" || !PATIENT_FILE_PATH.test(tep)) notFound();
  return <OpenPatientFile path={tep} />;
}
