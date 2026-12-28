"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { portalApi, type NotificationFilter, type ReviewInput } from "@/features/portal/api";
import { LIVE_REFRESH_MS, liveQuery } from "@/lib/live-query";
import { portalKeys } from "@/features/portal/keys";

// Hook dữ liệu của cổng người khám: màn hình chỉ gọi hook, không tự viết khóa cache hay đường dẫn.

export const usePortalOverview = () =>
  useQuery({ queryKey: portalKeys.overview, queryFn: portalApi.overview, ...liveQuery });

// ---- lịch hẹn ----
export const usePatientAppointments = () =>
  useQuery({ queryKey: portalKeys.appointments, queryFn: portalApi.appointments, ...liveQuery });

export const usePatientAppointment = (id: string) =>
  useQuery({ queryKey: portalKeys.appointment(id), queryFn: () => portalApi.appointment(id), enabled: Boolean(id), ...liveQuery });

export function useCancelAppointment(onDone?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => portalApi.cancelAppointment(id, reason),
    onSuccess: async () => {
      onDone?.();
      // Hủy lịch đổi cả danh sách, chi tiết và tổng quan.
      await Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.appointments }),
        client.invalidateQueries({ queryKey: portalKeys.overview }),
      ]);
    },
  });
}

export function useRescheduleAppointment(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { timeSlotId: string; reason?: string }) => portalApi.rescheduleAppointment(id, input),
    onSuccess: async () => {
      // Lịch cũ đóng, lịch mới xuất hiện: danh sách, chi tiết và tổng quan đều đổi.
      await Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.appointments }),
        client.invalidateQueries({ queryKey: portalKeys.overview }),
      ]);
    },
  });
}

export const useAppointmentReview = (id: string) =>
  useQuery({ queryKey: portalKeys.appointmentReview(id), queryFn: () => portalApi.appointmentReview(id), staleTime: 60_000 });

export function useSubmitReview(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewInput) => portalApi.submitReview(id, input),
    onSuccess: (review) => client.setQueryData(portalKeys.appointmentReview(id), review),
  });
}

// ---- hóa đơn ----
export const usePatientInvoices = () =>
  useQuery({ queryKey: portalKeys.invoices, queryFn: portalApi.invoices, ...liveQuery });

export const usePaymentProviders = (enabled: boolean) =>
  useQuery({ queryKey: portalKeys.paymentProviders, queryFn: portalApi.paymentProviders, enabled, staleTime: 10 * 60_000 });

export function useDeclineSupplement(invoiceId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (supplementId: string) => portalApi.declineSupplement(invoiceId, supplementId),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.invoice(invoiceId) }),
        client.invalidateQueries({ queryKey: portalKeys.invoices }),
        client.invalidateQueries({ queryKey: portalKeys.overview }),
      ]);
    },
  });
}

export const usePatientInvoice = (id: string) =>
  useQuery({
    queryKey: portalKeys.invoice(id),
    queryFn: () => portalApi.invoice(id),
    enabled: Boolean(id),
    ...liveQuery,
    // Còn giao dịch chờ kết quả thì tự hỏi lại; máy chủ ngừng báo khi giao dịch xong hoặc hết hạn.
    refetchInterval: ({ state }) => (state.data?.onlinePayment && !state.data.onlinePayment.underReview ? 5_000 : LIVE_REFRESH_MS),
  });

// Có liên kết cổng thanh toán thì chuyển sang đó; nếu không thì làm mới hóa đơn và tổng quan.
export function usePayInvoice(onSettled?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ invoiceId, provider }: { invoiceId: string; provider: string }) => portalApi.payInvoice(invoiceId, provider),
    // Bị từ chối thường vì nơi khác vừa mở thanh toán hoặc vừa trả xong: tải lại để trang hiện đúng tình trạng.
    onError: (_error, { invoiceId }) => client.invalidateQueries({ queryKey: portalKeys.invoice(invoiceId) }),
    onSuccess: async (payment, { invoiceId }) => {
      if (payment.paymentUrl) {
        // Bấm lùi từ cổng về thì trang phải biết đang có giao dịch dở.
        void client.invalidateQueries({ queryKey: portalKeys.invoice(invoiceId) });
        window.location.assign(payment.paymentUrl);
        return;
      }
      onSettled?.();
      await Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.invoices }),
        client.invalidateQueries({ queryKey: portalKeys.overview }),
      ]);
    },
  });
}

// ---- hồ sơ sức khỏe ----
export const useHealthRecords = () =>
  useQuery({ queryKey: portalKeys.healthRecords, queryFn: portalApi.healthRecords, ...liveQuery });

export const useMedicalRecord = (id: string) =>
  useQuery({ queryKey: portalKeys.medicalRecord(id), queryFn: () => portalApi.medicalRecord(id), enabled: Boolean(id), ...liveQuery });

export const usePrescription = (id: string) =>
  useQuery({ queryKey: portalKeys.prescription(id), queryFn: () => portalApi.prescription(id), enabled: Boolean(id), ...liveQuery });

// ---- hồ sơ cá nhân và người thân ----
export const usePatientProfile = () =>
  useQuery({ queryKey: portalKeys.profile, queryFn: portalApi.profile, staleTime: 30_000 });

export const usePatientDependent = (id: string) =>
  useQuery({
    queryKey: portalKeys.dependent(id),
    queryFn: async () => (await portalApi.dependents()).find((item) => item.id === id) || null,
    staleTime: 30_000,
  });

export function useUpdateProfile(onSaved?: () => void | Promise<void>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) => portalApi.updateProfile(body),
    onSuccess: async () => {
      await onSaved?.();
      await Promise.all([
        client.invalidateQueries({ queryKey: portalKeys.profile }),
        client.invalidateQueries({ queryKey: portalKeys.overview }),
      ]);
    },
  });
}

export function useCreateDependent(onDone?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) => portalApi.createDependent(body),
    onSuccess: async () => {
      onDone?.();
      await client.invalidateQueries({ queryKey: portalKeys.profile });
    },
  });
}

export function useUpdateDependent(id: string, onDone?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: unknown) => portalApi.updateDependent(id, body),
    onSuccess: async () => {
      onDone?.();
      await client.invalidateQueries({ queryKey: portalKeys.profile });
    },
  });
}

export function useArchiveDependent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => portalApi.archiveDependent(id),
    onSuccess: () => client.invalidateQueries({ queryKey: portalKeys.profile }),
  });
}

// ---- phiên đăng nhập ----
export const usePatientSessions = () =>
  useQuery({ queryKey: portalKeys.sessions, queryFn: portalApi.sessions, staleTime: 15_000 });

export function useRevokeSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => portalApi.revokeSession(id),
    onSuccess: () => client.invalidateQueries({ queryKey: portalKeys.sessions }),
  });
}

// ---- thông báo ----
export const usePatientNotifications = (filter: NotificationFilter, page: number) =>
  useQuery({
    queryKey: portalKeys.notificationList(filter, page),
    queryFn: () => portalApi.notifications(filter, page),
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

export const useUnreadNotificationCount = (enabled: boolean) =>
  useQuery({
    queryKey: portalKeys.unreadCount,
    queryFn: portalApi.unreadCount,
    enabled,
    staleTime: 30_000,
    refetchInterval: 3 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

export function useNotificationMutations() {
  const client = useQueryClient();
  // Khóa danh sách và số chưa đọc cùng nằm dưới tiền tố "notifications".
  const refresh = () => client.invalidateQueries({ queryKey: portalKeys.notifications });
  return {
    markRead: useMutation({ mutationFn: (id: string) => portalApi.markNotificationRead(id), onSuccess: refresh }),
    markAll: useMutation({ mutationFn: portalApi.markAllNotificationsRead, onSuccess: refresh }),
  };
}

// Đăng xuất mọi thiết bị khác: thu hồi từng phiên, không đụng phiên hiện tại.
export function useRevokeOtherSessions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => Promise.all(ids.map((id) => portalApi.revokeSession(id))),
    onSettled: () => client.invalidateQueries({ queryKey: portalKeys.sessions }),
  });
}
