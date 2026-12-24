import { Suspense } from "react";
import { PatientPortalShell } from "@/components/patient/patient-portal-shell";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <PatientPortalShell>
      {/* Các trang có tab đọc ?tab= trên đường dẫn. */}
      <Suspense>{children}</Suspense>
    </PatientPortalShell>
  );
}
