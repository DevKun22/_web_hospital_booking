"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest, AUTH_EXPIRED_EVENT, cancelDashboardRequests } from "@/lib/api";
import type { DashboardUser } from "@/lib/types";

type LoginResult = {
  challengeId: string;
  // Nơi nhận mã OTP đã được máy chủ che bớt (ví dụ nq*******@gmail.com).
  otpTarget: string;
  otpDeliveryStatus?: "PENDING" | "SENT" | "FAILED";
  debugOtp?: string;
  expiresAt: string;
  expiresIn: number;
  otpExpiresAt: string;
  otpExpiresIn: number;
  resendAfterSeconds?: number;
};

type VerifyResult = {
  user: DashboardUser;
  redirectPath: string;
};

type AuthContextValue = {
  user: DashboardUser | null;
  loading: boolean;
  sessionUnavailable: boolean;
  refreshUser: () => Promise<DashboardUser | null>;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyOtp: (challengeId: string, otp: string) => Promise<VerifyResult>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const userRef = useRef<DashboardUser | null>(null);
  const sessionCheck = useRef(0);

  const clearDashboardData = useCallback(() => {
    cancelDashboardRequests();
    const dashboard = { queryKey: ["dashboard"] };
    void queryClient.cancelQueries(dashboard, { revert: false });
    queryClient.removeQueries(dashboard);
  }, [queryClient]);

  const updateUser = useCallback((next: DashboardUser | null) => {
    if (userRef.current?.id !== next?.id) clearDashboardData();
    userRef.current = next;
    setUser(next);
  }, [clearDashboardData]);

  const endSession = useCallback(() => {
    sessionCheck.current += 1;
    if (!userRef.current) clearDashboardData();
    updateUser(null);
    setSessionUnavailable(false);
    setLoading(false);
  }, [clearDashboardData, updateUser]);

  const checkSession = useCallback(async (verifiedUser?: DashboardUser) => {
    const check = ++sessionCheck.current;
    setLoading(true);
    try {
      const currentUser = await apiRequest<DashboardUser>(
        "/auth/dashboard/me",
        {
          suppressAuthExpired: true,
        },
      );
      if (check !== sessionCheck.current) return null;
      if (!currentUser?.id) throw new Error("Thiếu thông tin tài khoản.");
      updateUser(currentUser);
      setSessionUnavailable(false);
      return currentUser;
    } catch (error) {
      if (check !== sessionCheck.current) return null;
      if (error instanceof ApiError && [401, 403].includes(error.status)) {
        const hadSession = Boolean(userRef.current);
        endSession();
        if (hadSession) router.replace("/login?expired=1");
        return null;
      }
      if (verifiedUser) updateUser(verifiedUser);
      setSessionUnavailable(true);
      return userRef.current;
    } finally {
      if (check === sessionCheck.current) setLoading(false);
    }
  }, [endSession, router, updateUser]);

  const refreshUser = useCallback(() => checkSession(), [checkSession]);

  // Phiên chỉ cần kiểm tra khi bước vào khu đăng nhập/quản trị, không phải ở mỗi lần đổi mục.
  // Gọi lại theo từng đường dẫn làm khung quản trị bị thay bằng màn hình tải sau mỗi lần bấm.
  const needsDashboardSession =
    pathname === "/login" || pathname.startsWith("/dashboard");

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (!needsDashboardSession) {
        setLoading(false);
        return;
      }

      void refreshUser();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [needsDashboardSession, refreshUser]);

  useEffect(() => {
    const handleAuthExpired = () => {
      endSession();
      router.replace("/login?expired=1");
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

    return () =>
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [endSession, router]);

  const login = useCallback((email: string, password: string) => {
    return apiRequest<LoginResult>("/auth/dashboard/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password },
    });
  }, []);

  const verifyOtp = useCallback(async (challengeId: string, otp: string) => {
    const result = await apiRequest<VerifyResult>(
      "/auth/dashboard/verify-otp",
      {
        method: "POST",
        body: { challengeId, otp },
      },
    );
    // Phản hồi xác thực chưa có danh sách quyền (chỉ /auth/dashboard/me có): nạp lại người dùng đầy đủ
    // ngay để sidebar hiện đúng các mục thay vì chỉ "Tổng quan" cho tới khi tải lại trang.
    clearDashboardData();
    const fullUser = await checkSession(result.user);
    if (!fullUser) throw new ApiError("Phiên đăng nhập đã hết hạn. Vui lòng thử lại.", 401);
    return result;
  }, [checkSession, clearDashboardData]);

  const logout = useCallback(async () => {
    endSession();
    await apiRequest<void>("/auth/dashboard/logout", { method: "POST" }).catch(
      () => undefined,
    );
    router.replace("/login");
  }, [endSession, router]);

  const value = useMemo(
    () => ({ user, loading, sessionUnavailable, refreshUser, login, verifyOtp, logout }),
    [user, loading, sessionUnavailable, refreshUser, login, verifyOtp, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}
