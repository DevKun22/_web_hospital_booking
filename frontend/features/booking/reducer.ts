import type { Appointment } from "@/lib/types";
import {
  createInitialDraft,
  createInitialState,
  type BookingDraft,
  type BookingSelection,
  type BookingSlot,
  type BookingState,
  type BookingStep,
  type PendingAppointment,
} from "@/features/booking/model";
import type { UrlPrefill } from "@/features/booking/prefill";

export type BookingAction =
  | { type: "date_defaulted"; date: string }
  | { type: "url_applied"; prefill: UrlPrefill }
  | { type: "selection_changed"; patch: Partial<BookingSelection> }
  | { type: "draft_changed"; patch: Partial<BookingDraft> }
  | { type: "slot_chosen"; slot: BookingSlot }
  | { type: "step_changed"; step: BookingStep }
  | { type: "review_opened" }
  | { type: "review_closed" }
  | { type: "error"; message: string; code?: string }
  | { type: "email_rejected"; message: string }
  | { type: "field_touched"; field: string }
  | { type: "submit_failed" }
  | { type: "step_invalid"; message: string }
  | { type: "otp_error"; message: string }
  | { type: "rate_limited"; until: number; message: string }
  | { type: "notice"; message: string }
  | { type: "submitting"; value: boolean }
  | { type: "hold_created"; pending: PendingAppointment; notice: string; resendAt: number }
  | { type: "pending_restored"; pending: PendingAppointment; notice: string; resendAt: number }
  | { type: "hold_expired"; message: string }
  | { type: "hold_released"; notice: string }
  | { type: "otp_changed"; otp: string }
  | { type: "otp_resent"; patch: Partial<PendingAppointment>; notice: string; resendAt: number }
  | { type: "otp_resend_wait"; resendAt: number }
  | { type: "verified"; appointment: Appointment; notice: string }
  | { type: "slots_loaded"; slots: BookingSlot[] }
  | { type: "kun_slot_checked"; candidate: string; slot?: BookingSlot; failed?: boolean }
  | { type: "kun_slot_retry" }
  | { type: "profile_applied"; ownerId: string; patch: Partial<BookingDraft> }
  | { type: "person_chosen"; dependentId: string; patch: Partial<BookingDraft> }
  | { type: "profile_cleared" }
  | { type: "reset" };

// Sửa lựa chọn hoặc thông tin làm phiếu giữ chỗ cũ không còn đúng: bỏ phiếu và các thông báo cũ.
const dropFlowState = (state: BookingState): BookingState => ({
  ...state,
  kunSlotCandidate: undefined,
  kunSlotCheckFailed: false,
  pending: null,
  verified: null,
  otp: "",
  notice: "",
  error: "",
  stepError: "",
});

const dateOnly = (value?: string | null) => value?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || "";

function reduceBooking(state: BookingState, action: BookingAction): BookingState {
  switch (action.type) {
    case "date_defaulted":
      return state.draft.date ? state : { ...state, draft: { ...state.draft, date: action.date } };
    case "url_applied": {
      // Ngữ cảnh từ liên kết "Đặt lịch" (trang bác sĩ, chuyên khoa, gói khám, chatbot). Store giữ phiếu qua các lần chuyển trang
      // nên ngữ cảnh mới phải thay lựa chọn cũ, nếu không liên kết sau lần đầu sẽ bị bỏ qua.
      const { prefill } = action;
      // Đang chờ xác thực OTP: phiếu giữ chỗ còn hiệu lực, không đổi lựa chọn bên dưới nó.
      if (state.pending) return state;
      const doctorId = prefill.doctorId || "";
      const packageId = prefill.packageId || "";
      const selection: BookingSelection = {
        departmentId: prefill.departmentId || "",
        doctorId,
        packageId,
        dependentId: prefill.followUpDependentId ?? state.selection.dependentId,
        followUpRecordId: prefill.followUpRecordId || "",
        serviceMode: prefill.serviceMode ?? (packageId ? "PACKAGE" : doctorId ? "DOCTOR_ONLY" : ""),
      };
      const sameSelection =
        selection.departmentId === state.selection.departmentId &&
        selection.doctorId === state.selection.doctorId &&
        selection.packageId === state.selection.packageId &&
        selection.followUpRecordId === state.selection.followUpRecordId &&
        selection.serviceMode === state.selection.serviceMode;
      const date = prefill.date || state.draft.date;
      if (prefill.browseSlots || prefill.continueKun) {
        const canChooseSchedule = Boolean(selection.doctorId && selection.departmentId &&
          (!prefill.continueKun || prefill.date));
        const kunSlotCandidate = prefill.continueKun && canChooseSchedule ? prefill.timeSlotId : undefined;
        return {
          ...dropFlowState(state),
          step: canChooseSchedule ? "schedule" : "service",
          selection,
          slot: null,
          kunSlotCandidate,
          draft: { ...state.draft, date, timeSlotId: "", timePeriod: prefill.timePeriod },
        };
      }
      if (sameSelection) {
        // Quay lại đúng liên kết đã dùng: giữ nguyên tiến độ, chỉ nhận thêm ngày hoặc giờ nếu liên kết có.
        const timeSlotId = prefill.timeSlotId || state.draft.timeSlotId;
        const slotChanged = timeSlotId !== state.draft.timeSlotId || date !== state.draft.date;
        return slotChanged
          ? { ...state, draft: { ...state.draft, date, timeSlotId }, slot: null }
          : state;
      }
      // Đổi bác sĩ, gói hoặc chuyên khoa: giờ đã chọn và các bước sau không còn đúng, quay về bước chọn dịch vụ.
      return {
        ...dropFlowState(state),
        step: "service",
        selection,
        slot: null,
        draft: { ...state.draft, date, timeSlotId: prefill.timeSlotId || "", timePeriod: undefined },
      };
    }
    case "selection_changed":
      return { ...dropFlowState(state), selection: { ...state.selection, ...action.patch } };
    case "draft_changed": {
      // Đổi ngày hoặc bỏ chọn giờ thì khung giờ đã chọn không còn hiệu lực.
      const clearsSlot = action.patch.timeSlotId === "" || (action.patch.date !== undefined && action.patch.date !== state.draft.date);
      return {
        ...dropFlowState(state),
        draft: { ...state.draft, ...action.patch },
        slot: clearsSlot ? null : state.slot,
        // Sửa email thì lỗi của email cũ không còn đúng; sửa ô khác thì giữ nguyên lỗi đang hiện.
        emailError: action.patch.patientEmail !== undefined ? "" : state.emailError,
      };
    }
    case "slot_chosen":
      return { ...dropFlowState(state), draft: { ...state.draft, timeSlotId: action.slot.id }, slot: action.slot };
    case "step_changed":
      return { ...state, step: action.step, reviewing: false, error: "", stepError: "", kunSlotCandidate: undefined, kunSlotCheckFailed: false };
    case "review_opened":
      return { ...state, reviewing: true, error: "", errorCode: "", stepError: "" };
    case "review_closed":
      return { ...state, reviewing: false, error: "" };
    case "error":
      // Lỗi khi gửi đưa người dùng về trang thông tin (có hướng xử lý tại chỗ); riêng điều khoản đổi thì đồng ý lại ngay trong hộp thoại.
      return { ...state, reviewing: state.reviewing && action.code === "TERMS_OUTDATED", error: action.message, errorCode: action.code ?? "", submitting: false };
    case "email_rejected":
      return { ...state, reviewing: false, emailError: action.message, error: "", submitting: false };
    case "rate_limited":
      return { ...state, reviewing: false, cooldownUntil: action.until, error: action.message, errorCode: "RATE_LIMITED", submitting: false };
    case "notice":
      return { ...state, notice: action.message };
    case "submitting":
      return { ...state, submitting: action.value };
    case "hold_created":
      return {
        ...state,
        pending: { ...action.pending, snapshot: { selection: state.selection, slot: state.slot, email: state.draft.patientEmail.trim() } },
        reviewing: false,
        resendAt: action.resendAt,
        notice: action.notice,
        error: "",
        submitting: false,
      };
    case "pending_restored": {
      const snapshot = action.pending.snapshot;
      const slot = snapshot?.slot ?? null;
      const draft = snapshot?.email ? { ...state.draft, patientEmail: snapshot.email } : state.draft;
      return {
        ...state,
        pending: action.pending,
        selection: snapshot?.selection ?? state.selection,
        slot,
        draft: slot ? { ...draft, timeSlotId: slot.id, date: dateOnly(slot.date) || draft.date } : draft,
        step: "details",
        resendAt: action.resendAt,
        notice: action.notice,
        error: "",
        submitting: false,
      };
    }
    case "hold_expired":
      return { ...state, reviewing: false, pending: null, otp: "", resendAt: 0, notice: "", error: action.message, step: "schedule", submitting: false };
    case "hold_released":
      return {
        ...state,
        pending: null,
        otp: "",
        resendAt: 0,
        step: "schedule",
        draft: { ...state.draft, timeSlotId: "" },
        slot: null,
        notice: action.notice,
        error: "",
        submitting: false,
      };
    case "otp_changed":
      return { ...state, otp: action.otp.replace(/\D/g, "").slice(0, 6), otpError: "" };
    case "field_touched":
      return state.touched.includes(action.field) ? state : { ...state, touched: [...state.touched, action.field] };
    case "submit_failed":
      return { ...state, submitAttempts: state.submitAttempts + 1, submitting: false };
    case "step_invalid":
      return { ...state, stepError: action.message, error: "" };
    case "otp_error":
      return { ...state, otpError: action.message, error: "", submitting: false };
    case "otp_resend_wait":
      return { ...state, resendAt: action.resendAt };
    case "otp_resent":
      return {
        ...state,
        pending: state.pending ? { ...state.pending, ...action.patch } : state.pending,
        resendAt: action.resendAt,
        notice: action.notice,
        error: "",
        submitting: false,
      };
    case "verified":
      return { ...state, verified: action.appointment, reviewing: false, pending: null, otp: "", resendAt: 0, notice: action.notice, error: "", submitting: false };
    case "slots_loaded": {
      // Đã giữ chỗ hoặc đã xác thực: khung giờ không còn nằm trong danh sách trống là bình thường, giữ nguyên.
      if (state.pending || state.verified) return state;
      const matched = action.slots.find((slot) => slot.id === state.draft.timeSlotId) ?? null;
      const timeSlotId = matched ? state.draft.timeSlotId : "";
      const date = dateOnly(matched?.date) || state.draft.date;
      if (timeSlotId === state.draft.timeSlotId && date === state.draft.date && matched === state.slot) return state;
      return { ...state, draft: { ...state.draft, date, timeSlotId }, slot: matched };
    }
    case "kun_slot_checked":
      if (state.pending || state.step !== "schedule" || state.kunSlotCandidate !== action.candidate) return state;
      if (action.failed) return { ...state, kunSlotCheckFailed: true };
      if (!action.slot) {
        return { ...state, kunSlotCandidate: undefined, stepError: "Giờ đã chọn trong Kun không còn khả dụng. Vui lòng chọn giờ khác." };
      }
      return {
        ...state,
        step: "details",
        slot: action.slot,
        draft: { ...state.draft, timeSlotId: action.slot.id },
        kunSlotCandidate: undefined,
        stepError: "",
      };
    case "kun_slot_retry":
      return { ...state, kunSlotCheckFailed: false };
    case "profile_applied": {
      // Đổi sang tài khoản khác: bỏ phần thông tin của người trước, chỉ giữ ngày và giờ đã chọn.
      const switched = Boolean(state.profileOwnerId && state.profileOwnerId !== action.ownerId);
      const base = switched ? { ...createInitialDraft(state.draft.date), timeSlotId: state.draft.timeSlotId } : state.draft;
      return { ...state, draft: { ...base, ...action.patch }, profileOwnerId: action.ownerId, selection: switched ? { ...state.selection, dependentId: "", followUpRecordId: "" } : state.selection };
    }
    case "person_chosen":
      // Đổi người khám: thông tin cá nhân thay hẳn theo người mới (không lẫn dữ liệu người trước), giữ ngày, giờ và lý do khám.
      return { ...dropFlowState(state), selection: { ...state.selection, dependentId: action.dependentId, followUpRecordId: action.dependentId === state.selection.dependentId ? state.selection.followUpRecordId : "" }, draft: { ...state.draft, ...action.patch }, touched: [], submitAttempts: 0, emailError: "" };
    case "profile_cleared":
      if (!state.profileOwnerId) return state;
      return {
        ...state,
        draft: { ...createInitialDraft(state.draft.date), timeSlotId: state.draft.timeSlotId },
        profileOwnerId: null,
        selection: { ...state.selection, dependentId: "", followUpRecordId: "" },
      };
    case "reset":
      return createInitialState();
    default:
      return state;
  }
}

// Hành động đặt lỗi hoặc thông báo: mỗi lần chạy là một lần báo mới dù nội dung trùng lần trước (vd. bấm Đặt lịch lại mà lỗi trùng
// ngày vẫn còn), nên giao diện dựa vào bộ đếm chứ không so sánh chuỗi.
const ERROR_ACTIONS = new Set<BookingAction["type"]>(["error", "rate_limited", "hold_expired"]);
const NOTICE_ACTIONS = new Set<BookingAction["type"]>(["notice", "hold_created", "pending_restored", "hold_released", "otp_resent", "verified"]);

export function bookingReducer(state: BookingState, action: BookingAction): BookingState {
  const next = reduceBooking(state, action);
  if (next === state) return next;
  const errorRaised = ERROR_ACTIONS.has(action.type) && next.error !== "";
  const noticeRaised = NOTICE_ACTIONS.has(action.type) && next.notice !== "";
  if (!errorRaised && !noticeRaised) return next;
  return {
    ...next,
    errorSeq: errorRaised ? state.errorSeq + 1 : next.errorSeq,
    noticeSeq: noticeRaised ? state.noticeSeq + 1 : next.noticeSeq,
  };
}
