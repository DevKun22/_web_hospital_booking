"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { PatientUser } from "@/lib/patient-portal-types";
import { portalKeys } from "@/features/portal/keys";
import { patientApiRequest } from "@/lib/patient-portal-api";
import {
  applySessionOutcome,
  checkPatientSession,
  initialSessionSnapshot,
  loadOptionalPatientSession,
  notifyPatientSessionChanged,
  patientSessionQueryKey,
  type SessionSnapshot,
} from "@/lib/patient-session-client";
import { SessionWarningDialog } from "@/components/patient/session-warning-dialog";
import { clearStoredChatbotConversation } from "@/lib/chatbot-ui";

type OtpChallenge = {
  challengeId: string;
  maskedTarget?: string;
  resendAfterSeconds?: number;
  expiresIn: number;
  deliveryStatus?: string;
  debugOtp?: string;
};

type PatientAuthContextValue = {
  user: PatientUser | null;
  loading: boolean;
  /** Lần kiểm tra phiên đầu tiên không trả lời được (mất mạng, máy chủ lỗi): chưa biết đã đăng nhập hay chưa, không phải đã đăng xuất. */
  sessionUnavailable: boolean;
  requestOtp: (email: string, terms?: PatientTermsPayload) => Promise<OtpChallenge>;
  verifyOtp: (challengeId: string, otp: string) => Promise<PatientUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<PatientUser | null>;
};

const WEB_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const WEB_IDLE_WARNING_MS = 2 * 60 * 1000;
const SERVER_ACTIVITY_TOUCH_MS = 5 * 60 * 1000;

const PatientAuthContext = createContext<PatientAuthContextValue | null>(null);

const patientFetch = async <T,>(path: string, init?: RequestInit) =>
  (await patientApiRequest<T>(path, init)).data;

// Email là định danh đăng nhập và nơi nhận OTP; chưa có tài khoản thì tạo khi xác thực thành công.
// Dùng được cả ngoài PatientAuthProvider (popup đăng nhập ở đầu trang công khai).
export type PatientTermsPayload = { termsAccepted?: boolean; termsVersion?: string };

export const requestPatientOtp = (email: string, terms?: PatientTermsPayload) =>
  patientFetch<OtpChallenge>("/auth/request-otp", {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), ...terms }),
  });

export const verifyPatientOtp = async (challengeId: string, otp: string) => {
  const { user } = await patientFetch<{ user: PatientUser }>("/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ challengeId, otp }),
  });
  notifyPatientSessionChanged();
  return user;
};

/** Đăng xuất và dọn mọi dữ liệu của người vừa dùng; dùng cho cổng người khám và menu tài khoản ở đầu trang công khai. */
export async function endPatientSession(queryClient: QueryClient) {
  // Dù máy chủ không phản hồi, vẫn xóa phiên phía trình duyệt.
  await patientApiRequest("/auth/logout", { method: "POST", allowEmpty: true }).catch(() => undefined);
  await queryClient.cancelQueries({ queryKey: patientSessionQueryKey });
  clearStoredChatbotConversation();
  queryClient.setQueryData(patientSessionQueryKey, null);
  notifyPatientSessionChanged();
  // Máy dùng chung: người đăng nhập kế tiếp không được thấy dữ liệu của người trước.
  queryClient.removeQueries({ queryKey: portalKeys.all });
}

export function PatientAuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  // Đầu trang công khai đã biết người đang đăng nhập thì vào cổng hiện khung ngay; vẫn hỏi lại phiên ở nền, hết phiên thì về đăng nhập.
  const [session, setSession] = useState<SessionSnapshot>(() => {
    const known = queryClient.getQueryData<PatientUser | null>(patientSessionQueryKey);
    return known ? { user: known, unavailable: false } : initialSessionSnapshot;
  });
  const [loading, setLoading] = useState(session.user === null);
  const [idleWarning, setIdleWarning] = useState(false);
  const [idleResetVersion, setIdleResetVersion] = useState(0);
  const lastServerActivityRef = useRef(0);
  const sessionRef = useRef(session);
  const user = session.user;

  const commitSession = useCallback((next: SessionSnapshot) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  // Chỉ 401 mới là đã đăng xuất. Lỗi mạng hay lỗi máy chủ giữ nguyên người dùng đang biết (hoặc báo "chưa kiểm tra được" nếu chưa biết ai),
  // để một lần mạng chập không đưa người dùng ra khỏi cổng và làm mất dữ liệu đang nhập.
  const refreshUser = useCallback(async () => {
    // Hỏi qua bộ nhớ dùng chung: đầu trang, thanh dưới và Kun hỏi cùng lúc thì chỉ có một yêu cầu tới máy chủ.
    const outcome = await checkPatientSession(() =>
      queryClient.fetchQuery({ queryKey: patientSessionQueryKey, queryFn: loadOptionalPatientSession, staleTime: 0, retry: false }));
    commitSession(applySessionOutcome(sessionRef.current, outcome));
    if (outcome.kind === "user") {
      lastServerActivityRef.current = Date.now();
    }
    setLoading(false);
    return sessionRef.current.user;
  }, [commitSession, queryClient]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshUser(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshUser]);

  const requestOtp = requestPatientOtp;

  const verifyOtp = useCallback(async (challengeId: string, otp: string) => {
    const user = await verifyPatientOtp(challengeId, otp);
    await queryClient.cancelQueries({ queryKey: patientSessionQueryKey });
    commitSession({ user, unavailable: false });
    setIdleWarning(false);
    lastServerActivityRef.current = Date.now();
    queryClient.setQueryData(patientSessionQueryKey, user);
    return user;
  }, [commitSession, queryClient]);

  const logout = useCallback(async () => {
    await endPatientSession(queryClient);
    commitSession({ user: null, unavailable: false });
    setIdleWarning(false);
  }, [commitSession, queryClient]);

  useEffect(() => {
    if (!user) return;

    let warningTimer = 0;
    let logoutTimer = 0;

    const scheduleIdleDeadline = () => {
      window.clearTimeout(warningTimer);
      window.clearTimeout(logoutTimer);
      setIdleWarning(false);
      warningTimer = window.setTimeout(
        () => setIdleWarning(true),
        WEB_IDLE_TIMEOUT_MS - WEB_IDLE_WARNING_MS,
      );
      logoutTimer = window.setTimeout(() => {
        void logout();
      }, WEB_IDLE_TIMEOUT_MS);
    };

    const recordUserActivity = () => {
      scheduleIdleDeadline();
      const now = Date.now();
      if (now - lastServerActivityRef.current >= SERVER_ACTIVITY_TOUCH_MS) {
        lastServerActivityRef.current = now;
        void refreshUser();
      }
    };

    scheduleIdleDeadline();
    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "keydown",
      "touchstart",
      "wheel",
    ];
    events.forEach((event) =>
      window.addEventListener(event, recordUserActivity, { passive: true }),
    );

    return () => {
      window.clearTimeout(warningTimer);
      window.clearTimeout(logoutTimer);
      events.forEach((event) =>
        window.removeEventListener(event, recordUserActivity),
      );
    };
  }, [idleResetVersion, logout, refreshUser, user]);

  const continueSession = useCallback(async () => {
    setIdleWarning(false);
    const profile = await refreshUser();
    if (profile) setIdleResetVersion((value) => value + 1);
  }, [refreshUser]);

  const value = useMemo(
    () => ({ user, loading, sessionUnavailable: session.unavailable, requestOtp, verifyOtp, logout, refreshUser }),
    [loading, logout, refreshUser, requestOtp, session.unavailable, user, verifyOtp],
  );

  return (
    <PatientAuthContext.Provider value={value}>
      {children}
      <SessionWarningDialog open={Boolean(user) && idleWarning} onContinue={() => void continueSession()} onLogout={() => void logout()} />
    </PatientAuthContext.Provider>
  );
}

export function usePatientAuth() {
  const value = useContext(PatientAuthContext);
  if (!value) throw new Error("usePatientAuth phải được dùng trong PatientAuthProvider");
  return value;
}

