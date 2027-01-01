"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { releaseAppointmentHold, resendAppointmentOtp, verifyAppointmentOtp, createAppointment } from "@/features/booking/api";
import {
  bookingFailureCode,
  bookingNeedsOtp,
  createInitialDraft,
  estimateCost,
  todayInVietnam,
  type BookingCatalog,
  type PendingAppointment,
} from "@/features/booking/model";
import { clearPendingAppointment, readPendingAppointment, writePendingAppointment } from "@/features/booking/pending-storage";
import { buildDependentPatch, buildProfilePrefill, buildSelfPatch, hasUrlPrefill, resolveUrlPrefill } from "@/features/booking/prefill";
import { useBookingStore } from "@/features/booking/store";
import { validateDetailFields, validateOtp, validateSchedule, validateService } from "@/features/booking/validation";
import { portalApi } from "@/features/portal/api";
import { portalKeys } from "@/features/portal/keys";
import type { PatientDependent } from "@/lib/patient-portal-types";
import { loadOptionalPatientSession, notifyPatientSessionChanged, patientSessionQueryKey } from "@/lib/patient-session-client";
import { fetchPublicAvailableSlots, usePublicAvailableSlots } from "@/lib/public-slots-query";
import { usePublicCapabilities } from "@/lib/public-capabilities-query";
import { queryKeys } from "@/lib/query-keys";
import { ApiError } from "@/lib/api";
import { PatientApiError } from "@/lib/patient-portal-api";
import { legalQueryKey, useLegal } from "@/lib/legal";

const RESEND_COOLDOWN_SECONDS = 30;

// Báo kết quả gửi lại mã. Không nêu mã lịch: mã chỉ hiện sau khi lịch đã được xác nhận.
const otpNotice = (status?: PendingAppointment["otpDeliveryStatus"]) => {
  if (status === "SENT") return "Đã gửi lại mã OTP.";
  if (status === "FAILED") return "Chưa gửi được mã OTP. Vui lòng gửi lại.";
  return "Yêu cầu gửi mã đã được tiếp nhận. Vui lòng kiểm tra email trong giây lát.";
};

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

// Lỗi từ API công khai (khách) là ApiError, từ cổng người khám (đã đăng nhập) là PatientApiError: hai lớp khác nhau nên phải đọc chung,
// kẻo người đã đăng nhập không nhận được xử lý riêng cho điều khoản mới, email trùng hay giới hạn tần suất.
type ServerFailure = { message: string; status: number; code?: string; retryAfterSeconds?: number };
const serverFailureOf = (error: unknown): ServerFailure | null =>
  error instanceof ApiError || error instanceof PatientApiError
    ? { message: error.message, status: error.status, code: error.code, retryAfterSeconds: error.retryAfterSeconds }
    : null;

// Điều phối luồng đặt lịch: nối trạng thái (reducer), dữ liệu máy chủ (khung giờ, kênh OTP, hồ sơ)
// và các bộ đếm giờ. Không chứa giao diện.
export function useBookingFlow(catalog: BookingCatalog) {
  const search = useSearchParams().toString();
  const queryClient = useQueryClient();
  const state = useBookingStore((store) => store.state);
  const dispatch = useBookingStore((store) => store.dispatch);
  const { selection, draft, pending } = state;
  const { kunSlotCandidate, kunSlotCheckFailed } = state;
  const checkingKunSlot = Boolean(kunSlotCandidate && !kunSlotCheckFailed && !pending);

  const [holdSeconds, setHoldSeconds] = useState(0);
  const [now, setNow] = useState(0);

  const slotsQuery = usePublicAvailableSlots({ doctorId: selection.doctorId, date: draft.date });
  const slots = useMemo(() => (selection.doctorId && draft.date ? slotsQuery.data ?? [] : []), [selection.doctorId, draft.date, slotsQuery.data]);
  const slotsLoading = slotsQuery.isLoading;
  const slotsError = slotsQuery.error instanceof Error ? slotsQuery.error.message : "";

  // OTP chỉ gửi qua email; false khi backend chưa cấu hình dịch vụ gửi thư (mặc định coi là khả dụng cho tới khi biết).
  const emailOtpAvailable = usePublicCapabilities().data?.otp.emailOtpAvailable ?? true;

  const terms = useLegal().data?.terms ?? null;

  // Lỗi không phải "chưa đăng nhập" (mạng chập, máy chủ Render đang khởi động nguội mất cả chục giây) thì thử lại vài lần, nếu không người đã
  // đăng nhập bị coi là khách và không được tự điền hồ sơ.
  const sessionQuery = useQuery({
    queryKey: patientSessionQueryKey,
    queryFn: loadOptionalPatientSession,
    retry: 4,
    retryDelay: (attempt) => Math.min(2000 * (attempt + 1), 8000),
    staleTime: 0,
  });
  const patient = sessionQuery.data ?? null;
  const sessionResolved = sessionQuery.isSuccess;

  // Hồ sơ người thân của tài khoản đang đăng nhập (cùng khóa gốc với trang Hồ sơ nên thêm hoặc xóa ở đó cũng làm mới ở đây).
  const dependentsQuery = useQuery({
    queryKey: [...portalKeys.profile, "dependents"],
    queryFn: portalApi.dependents,
    enabled: Boolean(patient),
    staleTime: 30_000,
  });
  const dependents = useMemo(() => (patient ? dependentsQuery.data ?? [] : []), [patient, dependentsQuery.data]);

  const refreshSlots = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.publicAvailableSlots({ doctorId: selection.doctorId, date: draft.date }) }),
    [queryClient, selection.doctorId, draft.date],
  );

  // Ngày mặc định là hôm nay (giờ Việt Nam), điền sau khi tải để tránh lệch giữa máy chủ và trình duyệt.
  useEffect(() => dispatch({ type: "date_defaulted", date: todayInVietnam() }), [dispatch]);

  // Áp dụng URL mới cả khi mở Kun ngay tại trang đặt lịch, nơi Next giữ component giữa hai lần điều hướng.
  const catalogReady = catalog.departments.length > 0 || catalog.doctors.length > 0 || catalog.packages.length > 0;
  const urlHandled = useRef<string | null>(null);
  useEffect(() => {
    if (urlHandled.current === search || !catalogReady) return;
    urlHandled.current = search;
    const prefill = resolveUrlPrefill(new URLSearchParams(search), catalog);
    if (hasUrlPrefill(prefill)) dispatch({ type: "url_applied", prefill });
  }, [catalogReady, catalog, dispatch, search]);

  // Khôi phục phiếu chờ OTP sau khi tải lại trang.
  useEffect(() => {
    if (useBookingStore.getState().state.pending) return;
    const restored = readPendingAppointment();
    if (!restored) return;
    const expiresAt = restored.holdExpiresAt ? new Date(restored.holdExpiresAt).getTime() : 0;
    if (expiresAt && expiresAt <= Date.now()) {
      clearPendingAppointment();
      dispatch({ type: "hold_expired", message: "Phiên giữ khung giờ trước đó đã hết hạn. Vui lòng chọn lại khung giờ." });
      return;
    }
    dispatch({
      type: "pending_restored",
      pending: restored,
      notice: "",
      resendAt: Date.now() + (restored.resendAfterSeconds ?? RESEND_COOLDOWN_SECONDS) * 1000,
    });
  }, [dispatch]);

  useEffect(() => {
    if (pending) writePendingAppointment(pending);
  }, [pending]);

  // Đếm ngược thời gian giữ khung giờ; hết giờ thì bỏ phiếu và làm mới khung giờ trống.
  const holdExpiresAt = pending?.holdExpiresAt ?? null;
  useEffect(() => {
    if (!holdExpiresAt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((new Date(holdExpiresAt).getTime() - Date.now()) / 1000));
      setHoldSeconds(remaining);
      if (remaining === 0) {
        clearPendingAppointment();
        dispatch({ type: "hold_expired", message: "Thời gian giữ khung giờ đã hết. Vui lòng chọn lại khung giờ để tiếp tục." });
        void refreshSlots();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [holdExpiresAt, dispatch, refreshSlots]);

  // Đồng hồ nhịp 1 giây chỉ chạy khi đang chờ được gửi lại OTP.
  const resendAt = state.resendAt;
  useEffect(() => {
    if (!resendAt) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= resendAt) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendAt]);
  // Trước nhịp đầu tiên coi như còn đủ thời gian chờ (resendAt vừa được đặt).
  const resendCooldown = resendAt ? Math.max(0, Math.ceil((resendAt - (now || resendAt - RESEND_COOLDOWN_SECONDS * 1000)) / 1000)) : 0;

  // Đồng bộ khung giờ đã chọn với danh sách mới: giờ không còn trống thì bỏ chọn.
  useEffect(() => {
    if (slotsQuery.data && selection.doctorId && draft.date) dispatch({ type: "slots_loaded", slots: slotsQuery.data });
  }, [slotsQuery.data, selection.doctorId, draft.date, dispatch]);

  // Giờ mang từ Kun chỉ là lựa chọn. Bỏ qua cache cũ trước khi mở bước nhập thông tin.
  useEffect(() => {
    if (!kunSlotCandidate || !checkingKunSlot || state.step !== "schedule") return;
    const date = draft.date;
    const doctorId = selection.doctorId;
    if (!doctorId || !date || date < todayInVietnam()) {
      dispatch({ type: "kun_slot_checked", candidate: kunSlotCandidate });
      return;
    }
    let active = true;
    const filters = { doctorId, date };
    void queryClient.fetchQuery({
      queryKey: queryKeys.publicAvailableSlots(filters),
      queryFn: () => fetchPublicAvailableSlots(filters),
      staleTime: 0,
    }).then(
      (freshSlots) => {
        if (!active) return;
        const slot = freshSlots.find((item) => item.id === kunSlotCandidate && item.date.slice(0, 10) === date);
        dispatch({ type: "kun_slot_checked", candidate: kunSlotCandidate, slot });
      },
      () => {
        if (active) dispatch({ type: "kun_slot_checked", candidate: kunSlotCandidate, failed: true });
      },
    );
    return () => { active = false; };
  }, [checkingKunSlot, dispatch, draft.date, kunSlotCandidate, queryClient, selection.doctorId, state.step]);

  // Tự điền từ hồ sơ tài khoản khi đăng nhập; đăng xuất thì xóa phần đã tự điền. `profileOwnerId` nằm trong danh sách phụ thuộc: phiếu bị
  // xóa sạch (Đặt lịch khác) làm nó về null thì hiệu ứng chạy lại và điền hồ sơ cho lần đặt mới.
  const profileOwnerId = state.profileOwnerId;
  useEffect(() => {
    const current = useBookingStore.getState().state;
    if (patient) {
      if (current.profileOwnerId === patient.id) return;
      // Đổi sang tài khoản khác: tự điền lại từ đầu, chỉ giữ ngày và giờ đã chọn.
      const switched = Boolean(current.profileOwnerId);
      const base = switched ? { ...createInitialDraft(current.draft.date), timeSlotId: current.draft.timeSlotId } : current.draft;
      dispatch({ type: "profile_applied", ownerId: patient.id, patch: buildProfilePrefill(base, patient) });
    } else if (sessionResolved) {
      dispatch({ type: "profile_cleared" });
    }
  }, [patient, sessionResolved, profileOwnerId, dispatch]);

  // Đặt theo lời hẹn tái khám: liên kết đã chọn sẵn người khám, điền đúng hồ sơ của người đó một lần.
  const followUpApplied = useRef("");
  useEffect(() => {
    const { followUpRecordId, dependentId } = selection;
    if (!followUpRecordId || followUpApplied.current === followUpRecordId || !patient || profileOwnerId !== patient.id || !dependentsQuery.isSuccess) return;
    followUpApplied.current = followUpRecordId;
    const dependent = dependentId ? dependents.find((item) => item.id === dependentId) : null;
    if (dependentId && !dependent) return;
    const current = useBookingStore.getState().state.draft;
    dispatch({ type: "person_chosen", dependentId, patch: dependent ? buildDependentPatch(dependent, patient) : buildSelfPatch(current, patient) });
  }, [selection, patient, profileOwnerId, dependents, dependentsQuery.isSuccess, dispatch]);

  const profilePrefilled = !selection.dependentId && Boolean(
    patient && ((patient.fullName && draft.patientName === patient.fullName) || (patient.email && draft.patientEmail === patient.email)),
  );

  // ---- hành động ----
  const fail = useCallback((message: string, code?: string) => dispatch({ type: "error", message, code }), [dispatch]);

  // Chọn người khám: "" là bản thân, ngược lại là mã hồ sơ người thân.
  const choosePerson = useCallback(
    (dependentId: string, list: PatientDependent[] = dependents) => {
      if (!patient) return;
      const dependent = dependentId ? list.find((item) => item.id === dependentId) : null;
      if (dependentId && !dependent) return;
      const current = useBookingStore.getState().state.draft;
      dispatch({ type: "person_chosen", dependentId, patch: dependent ? buildDependentPatch(dependent, patient) : buildSelfPatch(current, patient) });
    },
    [patient, dependents, dispatch],
  );

  // Thêm nhanh một người thân rồi chọn luôn; lỗi trả về để form hiện tại chỗ.
  const addDependent = useCallback(
    async (body: { fullName: string; relationship: string; dateOfBirth: string | null; gender: string | null }) => {
      const created = (await portalApi.createDependent({ ...body, hasBHYT: false, consentConfirmed: true })).data as PatientDependent;
      await queryClient.invalidateQueries({ queryKey: portalKeys.profile });
      choosePerson(created.id, [created]);
    },
    [queryClient, choosePerson],
  );

  const continueFromService = useCallback(() => {
    const error = validateService(selection);
    if (error) return dispatch({ type: "step_invalid", message: error });
    dispatch({ type: "step_changed", step: "schedule" });
  }, [selection, dispatch]);

  const continueFromSchedule = useCallback(() => {
    const error = validateSchedule(draft, todayInVietnam());
    if (error) return dispatch({ type: "step_invalid", message: error });
    dispatch({ type: "step_changed", step: "details" });
  }, [draft, dispatch]);

  const goToStep = useCallback((step: "service" | "schedule" | "details") => dispatch({ type: "step_changed", step }), [dispatch]);

  // Chặn gửi lặp: `state.submitting` chỉ đổi sau khi giao diện vẽ lại nên bấm đúp rất nhanh vẫn lọt hai yêu cầu; cờ này đổi ngay.
  const submitInFlight = useRef(false);

  // Mở hộp thoại kiểm tra khi mọi ô đã đúng; còn thiếu thì chỉ ra tại chỗ.
  const openReview = useCallback(() => {
    const today = todayInVietnam();
    const earlier = validateService(selection) || validateSchedule(draft, today);
    if (earlier) return fail(earlier);
    if (Object.keys(validateDetailFields(draft, today)).length > 0) return dispatch({ type: "submit_failed" });
    dispatch({ type: "review_opened" });
  }, [selection, draft, dispatch, fail]);

  const closeReview = useCallback(() => dispatch({ type: "review_closed" }), [dispatch]);

  const editEmail = useCallback(() => {
    dispatch({ type: "review_closed" });
    // Sau khi hộp thoại trả tiêu điểm về nút mở nó.
    window.setTimeout(() => document.getElementById("patientEmail")?.focus(), 0);
  }, [dispatch]);

  const submitDetails = useCallback(async () => {
    if (submitInFlight.current) return;
    const today = todayInVietnam();
    // Thiếu lựa chọn ở các bước trước là hiếm (đã chặn ở từng bước): báo bằng thông báo nổi. Lỗi nhập liệu thì hiện tại từng ô.
    const earlier = validateService(selection) || validateSchedule(draft, today);
    if (earlier) return fail(earlier);
    // Đặt lịch có bước OTP (khách, hoặc người đã đăng nhập đặt cho người thân) phải đồng ý điều khoản (nếu cơ sở đã soạn) trước khi nhận OTP;
    // người đã đăng nhập đặt cho chính mình đã đồng ý lúc đăng nhập.
    const needsTerms = bookingNeedsOtp(Boolean(patient), selection.dependentId) && Boolean(terms);
    if (Object.keys(validateDetailFields(draft, today)).length > 0) {
      dispatch({ type: "review_closed" });
      dispatch({ type: "submit_failed" });
      return;
    }
    if (needsTerms && !draft.termsAccepted) return;

    submitInFlight.current = true;
    dispatch({ type: "submitting", value: true });
    try {
      const created = await createAppointment(selection, draft, needsTerms ? { termsAccepted: true, termsVersion: terms!.version } : undefined, Boolean(patient));
      if (created.kind === "confirmed") {
        // Đã đăng nhập, đặt cho chính mình: lịch được xác nhận ngay, không có bước OTP.
        void queryClient.invalidateQueries({ queryKey: portalKeys.all });
        dispatch({ type: "verified", appointment: created.appointment, notice: "" });
      } else {
        dispatch({
          type: "hold_created",
          pending: created.pending,
          // Hộp thoại nhập mã đã nói mã gửi đi đâu (và cảnh báo khi gửi lỗi) nên không cần thông báo nổi.
          notice: "",
          resendAt: Date.now() + (created.pending.resendAfterSeconds ?? RESEND_COOLDOWN_SECONDS) * 1000,
        });
      }
      void refreshSlots();
    } catch (err) {
      const failure = serverFailureOf(err);
      if (failure?.code === "TERMS_OUTDATED") {
        // Điều khoản vừa được cập nhật: tải lại bản mới và bắt đồng ý lại.
        dispatch({ type: "draft_changed", patch: { termsAccepted: false } });
        void queryClient.invalidateQueries({ queryKey: legalQueryKey });
        fail(failure.message, failure.code);
      } else if (failure?.code === "EMAIL_UNAVAILABLE") {
        // Lỗi của riêng ô Email: hiện ngay dưới ô (có focus) thay vì thông báo nổi tự tắt.
        dispatch({ type: "email_rejected", message: failure.message });
      } else if (failure?.status === 429) {
        // Bị giới hạn tần suất: khóa nút và đếm ngược đúng số giây máy chủ yêu cầu chờ.
        const seconds = failure.retryAfterSeconds ?? 60;
        dispatch({ type: "rate_limited", until: Date.now() + seconds * 1000, message: failure.message });
      } else {
        const code = failure ? bookingFailureCode(failure) : undefined;
        // Giờ vừa có người khác đặt: tải lại danh sách để giờ không còn trống bị bỏ chọn, người dùng chọn giờ khác ngay.
        if (code === "SLOT_UNAVAILABLE") void refreshSlots();
        fail(failure?.message ?? messageOf(err, "Không tạo được lịch hẹn"), code);
      }
    } finally {
      submitInFlight.current = false;
    }
  }, [selection, draft, patient, terms, queryClient, dispatch, fail, refreshSlots]);

  const verifyOtp = useCallback(async () => {
    if (!pending) return;
    const error = validateOtp(state.otp);
    if (error) return dispatch({ type: "otp_error", message: error });

    dispatch({ type: "submitting", value: true });
    try {
      const { appointment, user } = await verifyAppointmentOtp(pending.appointmentId, state.otp);
      // Máy chủ đã đăng nhập cổng người khám bằng cookie: cập nhật phiên để nút "Xem lịch của tôi" vào thẳng cổng.
      if (user) {
        await queryClient.cancelQueries({ queryKey: patientSessionQueryKey });
        queryClient.setQueryData(patientSessionQueryKey, user);
        notifyPatientSessionChanged();
      }
      clearPendingAppointment();
      dispatch({ type: "verified", appointment, notice: "" });
      void refreshSlots();
    } catch (err) {
      // Mã sai hoặc hết hạn là lỗi của ô nhập mã: hiện ngay dưới ô. Lỗi mạng, giới hạn tần suất hoặc máy chủ thì dùng thông báo nổi.
      const message = messageOf(err, "Xác thực OTP thất bại");
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) dispatch({ type: "otp_error", message });
      else fail(message);
    }
  }, [pending, state.otp, dispatch, fail, refreshSlots, queryClient]);

  const resendOtp = useCallback(async () => {
    if (!pending) return;
    dispatch({ type: "submitting", value: true });
    try {
      const result = await resendAppointmentOtp(pending.appointmentId);
      dispatch({
        type: "otp_resent",
        resendAt: Date.now() + (result.resendAfterSeconds ?? RESEND_COOLDOWN_SECONDS) * 1000,
        patch: {
          expiresIn: result.expiresIn,
          resendAfterSeconds: result.resendAfterSeconds,
          otpDeliveryStatus: result.otpDeliveryStatus,
          debugOtp: result.debugOtp,
          holdExpiresAt: result.holdExpiresAt,
        },
        notice: otpNotice(result.otpDeliveryStatus),
      });
    } catch (err) {
      const failure = serverFailureOf(err);
      if (failure?.retryAfterSeconds !== undefined) {
        dispatch({ type: "otp_resend_wait", resendAt: Date.now() + failure.retryAfterSeconds * 1000 });
      }
      fail(messageOf(err, "Không gửi lại được OTP"));
    }
  }, [pending, dispatch, fail]);

  const abandonPending = useCallback(async () => {
    if (!pending || state.submitting) return;
    dispatch({ type: "submitting", value: true });
    try {
      await releaseAppointmentHold(pending);
      clearPendingAppointment();
      setHoldSeconds(0);
      dispatch({
        type: "hold_released",
        notice: pending.holdReleaseToken
          ? "Đã trả khung giờ. Vui lòng chọn thời gian khác để tiếp tục."
          : "Đã đóng phiên xác thực cũ. Vui lòng chọn lại khung giờ.",
      });
      void refreshSlots();
    } catch (err) {
      fail(messageOf(err, "Không thể trả khung giờ lúc này. Vui lòng thử lại."));
    }
  }, [pending, state.submitting, dispatch, fail, refreshSlots]);

  const startNewBooking = useCallback(() => {
    clearPendingAppointment();
    dispatch({ type: "reset" });
    dispatch({ type: "date_defaulted", date: todayInVietnam() });
  }, [dispatch]);

  // Đóng hộp thoại kết quả: bắt đầu phiếu mới nhưng vẫn nhắc mã lịch vừa đặt.
  const finish = useCallback(() => {
    const code = useBookingStore.getState().state.verified?.bookingCode;
    startNewBooking();
    if (code) dispatch({ type: "notice", message: `Đã đặt lịch ${code}.` });
  }, [startNewBooking, dispatch]);

  // Rời trang sau khi đặt xong thì lần vào sau là phiếu mới, không mở lại hộp thoại kết quả.
  useEffect(
    () => () => {
      if (useBookingStore.getState().state.verified) dispatch({ type: "reset" });
    },
    [dispatch],
  );

  return {
    state,
    dispatch,
    catalog,
    slots,
    slotsLoading,
    checkingKunSlot,
    slotsError,
    emailOtpAvailable,
    patient,
    dependents,
    dependentsLoading: dependentsQuery.isLoading,
    profilePrefilled,
    termsRequired: bookingNeedsOtp(Boolean(patient), selection.dependentId) && Boolean(terms),
    skipsOtp: !bookingNeedsOtp(Boolean(patient), selection.dependentId),
    holdSeconds,
    resendCooldown,
    cost: estimateCost(selection, catalog),
    actions: { choosePerson, addDependent, continueFromService, continueFromSchedule, goToStep, openReview, closeReview, editEmail, submitDetails, verifyOtp, resendOtp, abandonPending, startNewBooking, finish },
  };
}

export type BookingFlow = ReturnType<typeof useBookingFlow>;
