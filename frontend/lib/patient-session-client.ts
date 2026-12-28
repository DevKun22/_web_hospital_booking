"use client";

import { useQuery } from "@tanstack/react-query";
import { PatientApiError, patientApiRequest } from "@/lib/patient-portal-api";
import type { PatientUser } from "@/lib/patient-portal-types";

export const patientSessionQueryKey = ["patient-session"] as const;
export const PATIENT_SESSION_CHANGE_KEY = "hospital-patient-session-changed";

/** Nhắc các tab kiểm tra lại cookie sau một lần đăng nhập hoặc đăng xuất. */
export function notifyPatientSessionChanged() {
  try {
    window.localStorage.setItem(PATIENT_SESSION_CHANGE_KEY, `${Date.now()}-${Math.random()}`);
  } catch {
    // Tab khác vẫn kiểm tra lại khi được đưa ra trước.
  }
}

export const PATIENT_APPOINTMENTS_PATH = "/tai-khoan/lich-hen";
export const PATIENT_LOGIN_LOOKUP_HREF = `/tai-khoan/dang-nhap?next=${PATIENT_APPOINTMENTS_PATH}`;

// Liên kết tra cứu lịch hẹn theo phiên: đã đăng nhập (hoặc đang kiểm tra) vào thẳng cổng, chưa đăng nhập mới qua đăng nhập.
function patientLookupLink(user: PatientUser | null | undefined) {
  return user === null
    ? { href: PATIENT_LOGIN_LOOKUP_HREF, label: "Tra cứu lịch hẹn" }
    : { href: PATIENT_APPOINTMENTS_PATH, label: user ? "Lịch hẹn của tôi" : "Tra cứu lịch hẹn" };
}

/** Người đang đăng nhập: `undefined` là chưa biết, `null` là khách. Mọi nơi dùng chung một lần hỏi phiên. */
export function useKnownPatient() {
  return useQuery({ queryKey: patientSessionQueryKey, queryFn: loadOptionalPatientSession, retry: false, staleTime: 30_000, refetchOnWindowFocus: true }).data;
}

export function usePatientLookupLink() {
  return patientLookupLink(useKnownPatient());
}

// Cố ý không nhận tín hiệu hủy: nhiều nơi cùng chờ một câu trả lời, một nơi gỡ khỏi trang không được làm hỏng câu hỏi của nơi khác.
export async function loadOptionalPatientSession(): Promise<PatientUser | null> {
  try {
    // Khách trả `data: null` (200); 401 cũ vẫn được coi là chưa đăng nhập để tương thích.
    return (await patientApiRequest<PatientUser | null>("/phien")).data ?? null;
  } catch (error) {
    if (error instanceof PatientApiError && error.status === 401) return null;
    throw error;
  }
}

// Kết quả một lần hỏi "phiên còn không". Chỉ 401 mới nghĩa là đã đăng xuất; lỗi mạng hay lỗi máy chủ là "chưa biết", không được
// coi như đăng xuất (người dùng đang nhập dở sẽ bị đưa về trang đăng nhập chỉ vì một lần mạng chập).
export type SessionOutcome =
  | { kind: "user"; user: PatientUser }
  | { kind: "signed-out" }
  | { kind: "unavailable" };

/** Trạng thái phiên đang hiển thị. `unavailable` chỉ đúng khi chưa có người dùng nào được biết và lần kiểm tra đầu không trả lời được. */
export type SessionSnapshot = { user: PatientUser | null; unavailable: boolean };

export const initialSessionSnapshot: SessionSnapshot = { user: null, unavailable: false };

export async function checkPatientSession(load: () => Promise<PatientUser | null> = loadOptionalPatientSession): Promise<SessionOutcome> {
  try {
    const user = await load();
    return user ? { kind: "user", user } : { kind: "signed-out" };
  } catch {
    return { kind: "unavailable" };
  }
}

export function applySessionOutcome(current: SessionSnapshot, outcome: SessionOutcome): SessionSnapshot {
  switch (outcome.kind) {
    case "user":
      return { user: outcome.user, unavailable: false };
    case "signed-out":
      return { user: null, unavailable: false };
    case "unavailable":
      // Đã biết người dùng thì giữ nguyên, lần kiểm tra sau sẽ thử lại; chưa biết thì báo để giao diện cho thử lại.
      return { user: current.user, unavailable: current.user === null };
  }
}
