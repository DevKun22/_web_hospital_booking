import "server-only";

import { NextResponse } from "next/server";
import { getAuthorizedPatientResponse } from "@/lib/patient-session-server";
import { PATIENT_REFRESH_HEADER } from "@/lib/patient-session-protocol";

export async function servePatientFile(
  request: Request,
  backendPath: string,
  fileName: string,
  missingMessage: string,
) {
  const upstream = await getAuthorizedPatientResponse(backendPath, {
    headers: { Accept: "application/pdf,image/*,application/octet-stream" },
  });
  const requestUrl = new URL(request.url);
  if (upstream.headers.get(PATIENT_REFRESH_HEADER) === "1" && !requestUrl.searchParams.has("da-lam-moi")) {
    const viewer = new URL("/tai-khoan/mo-tep", requestUrl);
    viewer.searchParams.set("tep", requestUrl.pathname);
    return NextResponse.redirect(viewer, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!upstream.ok) {
    const message = upstream.status === 404 ? missingMessage : "Không thể tải tệp kết quả.";
    return NextResponse.json({ success: false, message }, {
      status: upstream.status,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "application/octet-stream",
      "Content-Disposition": upstream.headers.get("content-disposition") || `inline; filename="${fileName}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
