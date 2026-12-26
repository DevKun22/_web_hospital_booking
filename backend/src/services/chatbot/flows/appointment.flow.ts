import { randomUUID } from "crypto";
import PatientPortalService from "../../patientPortal.service.js";
import PolicyService from "../../policy.service.js";
import { PATIENT_CANCEL_ALLOWED_STATUSES } from "../../appointment/appointment.shared.js";
import { AppError } from "../../../utils/appError.js";
import { getVietnamNowParts } from "../../../utils/time.js";
import { claimPendingAction, type ChatSessionState, type PendingAction } from "../chatbot.session.js";
import { formatDateLabel } from "./booking.builders.js";
import { mentionedAppointments } from "../language/appointment.mention.js";
import { appointmentGroupOf } from "../../../utils/appointmentValidity.js";
import type {
  AIChatbotOutput,
  ChatAction,
  ChatbotActor,
  ChatbotResultGroup,
  ChatBookingDraft,
  ChatOperation,
  SuggestedAction,
} from "../chatbot.types.js";

// Lịch hẹn cá nhân trong khung chat: tra cứu, hủy (có xác nhận), đổi lịch (chuyển nhân viên). Danh tính CHỈ lấy từ token đã
// xác thực (actor); mã lịch, ngày hay "lịch của tôi" trong tin nhắn chỉ dùng để chọn trong các lịch của chính tài khoản đó.
// Mọi đọc/ghi đi qua PatientPortalService (cùng đường với cổng người khám): kiểm quyền sở hữu, trạng thái và mốc khóa hủy ở đó.
// Không gọi AI ở đây và không gửi thông tin lịch hẹn cho AI.

const MAX_CARDS = 5;
const FETCH_LIMIT = 100;
const CANCEL_REASON = "Người khám tự hủy qua trợ lý ảo Kun";

type PortalAppointment = Awaited<ReturnType<typeof PatientPortalService.getAppointment>>;

export type AppointmentFlowResult = {
  output: AIChatbotOutput;
  /** undefined: giữ nguyên thao tác đang chờ; null: xóa; giá trị: đặt thao tác chờ mới. */
  pendingAction?: PendingAction | null;
  /** Câu trả lời có thông tin lịch hẹn cá nhân: không lưu nguyên văn vào nhật ký. */
  personal: boolean;
  /** Đã thực hiện thay đổi dữ liệu thật (để ghi vào vết). */
  mutated?: boolean;
};

type FlowInput = {
  operation: ChatOperation;
  action?: ChatAction;
  actor: ChatbotActor;
  session: ChatSessionState;
  draft: ChatBookingDraft;
  message: string;
  appointmentRef?: string | null;
  now?: Date;
};

const LOOKUP_PORTAL_ACTION: SuggestedAction = { type: "LOOKUP_APPOINTMENT", label: "Mở lịch hẹn của tôi", payload: {} };
const CONTACT_STAFF_ACTION: SuggestedAction = { type: "CONTACT_STAFF", label: "Liên hệ nhân viên", payload: {} };

const output = (input: Partial<AIChatbotOutput> & Pick<AIChatbotOutput, "reply" | "intent" | "draft">): AIChatbotOutput => ({
  state: "SHOWING_APPOINTMENTS",
  nextStep: "END",
  confidence: 0.9,
  suggestedActions: [],
  ...input,
});

const canCancel = (item: PortalAppointment, now: Date) =>
  PATIENT_CANCEL_ALLOWED_STATUSES.includes(item.status) && new Date(item.cancelDeadline).getTime() > now.getTime();

const dateOf = (item: PortalAppointment) => item.appointmentDate.toISOString().slice(0, 10);

const doctorNameOf = (item: PortalAppointment) =>
  item.doctor?.user?.fullName ? `${item.doctor.title || ""} ${item.doctor.user.fullName}`.trim() : null;

const describe = (item: PortalAppointment) =>
  `lịch ${item.bookingCode} lúc ${item.startTime} ngày ${formatDateLabel(dateOf(item))}${doctorNameOf(item) ? ` với ${doctorNameOf(item)}` : ""}`;

/** Thẻ lịch hẹn chỉ gồm điều cần để nhận ra lịch; không có tên, liên hệ hay lý do khám của người khám. */
const appointmentCards = (items: PortalAppointment[], now: Date, title: string): ChatbotResultGroup[] =>
  items.length
    ? [
        {
          type: "appointments",
          title,
          items: items.slice(0, MAX_CARDS).map((item) => ({
            type: "appointment" as const,
            id: item.id,
            bookingCode: item.bookingCode,
            date: dateOf(item),
            startTime: item.startTime,
            endTime: item.endTime,
            status: item.status,
            doctorName: doctorNameOf(item),
            departmentName: item.department?.name ?? null,
            canCancel: canCancel(item, now),
            activeUntil: item.activeUntil,
            cancelDeadline: item.cancelDeadline,
          })),
          total: items.length,
          limit: MAX_CARDS,
          viewAll: { label: "Xem tất cả lịch hẹn" },
        },
      ]
    : [];

const loginRequired = (operation: ChatOperation, draft: ChatBookingDraft): AppointmentFlowResult => ({
  personal: false,
  output: output({
    reply:
      operation === "RESCHEDULE_APPOINTMENT"
        ? "Quý khách đổi giờ khám được ngay trong cổng người khám: đăng nhập, mở chi tiết lịch hẹn rồi chọn Đổi lịch. Cần đổi bác sĩ hoặc đã quá hạn thì liên hệ nhân viên kèm mã đặt lịch nhé."
        : "Để xem hoặc hủy lịch hẹn, Quý khách cần đăng nhập tài khoản người khám bằng email đã đặt lịch. Đăng nhập xong, Quý khách quay lại hỏi Kun là được.",
    intent: operation === "CANCEL_APPOINTMENT" ? "APPOINTMENT_CANCEL" : operation === "RESCHEDULE_APPOINTMENT" ? "APPOINTMENT_RESCHEDULE" : "APPOINTMENT_LOOKUP",
    state: "LOGIN_REQUIRED",
    nextStep: "LOGIN",
    draft,
    suggestedActions: [
      { type: "LOGIN_REQUIRED", label: "Đăng nhập để xem lịch", payload: { next: "/tai-khoan/lich-hen" } },
      CONTACT_STAFF_ACTION,
    ],
  }),
});

const ownAppointments = async (patientId: string) =>
  (await PatientPortalService.listAppointments(patientId, { page: 1, limit: FETCH_LIMIT })).items as PortalAppointment[];

const soonestFirst = (items: PortalAppointment[]) =>
  [...items].sort((a, b) => `${dateOf(a)} ${a.startTime}`.localeCompare(`${dateOf(b)} ${b.startTime}`));

/** Lịch người dùng đang nhắc: chữ của chính họ được xét trước, phần AI ghi lại chỉ dùng khi câu không nói rõ lịch nào. */
const mentionOf = (items: PortalAppointment[], input: FlowInput, now: Date) => {
  const today = getVietnamNowParts(now).date;
  const said = mentionedAppointments(items, input.message, today);
  if (said.said || !input.appointmentRef) return said;
  const byAI = mentionedAppointments(items, input.appointmentRef, today);
  return byAI.said ? byAI : said;
};

/** Vì sao lịch này không tự hủy được, nói theo đúng tình trạng của lịch. */
const blockedReason = (item: PortalAppointment, now: Date) => {
  const group = appointmentGroupOf(item, now);
  if (group === "DONE") return "đã khám xong";
  if (group === "CANCELLED") return "đã được hủy trước đó";
  if (group === "MOVED") return "đã được đổi sang lịch khác";
  if (group === "NO_SHOW") return "được ghi nhận là không đến khám";
  if (group === "OVERDUE" || group === "UNCLOSED") return "đã qua giờ khám";
  return PATIENT_CANCEL_ALLOWED_STATUSES.includes(item.status) ? "đã qua mốc tự hủy theo chính sách" : "không còn ở trạng thái tự hủy được";
};

const askConfirmation = async (item: PortalAppointment, input: FlowInput, now: Date): Promise<AppointmentFlowResult> => {
  const { kunCancelConfirmationMinutes } = await PolicyService.get();
  const pending: PendingAction = {
    type: "CANCEL_APPOINTMENT",
    appointmentId: item.id,
    userId: input.actor!.userId,
    sessionId: input.session.id,
    nonce: randomUUID(),
    expiresAt: new Date(now.getTime() + kunCancelConfirmationMinutes * 60_000).toISOString(),
  };
  return {
    personal: true,
    pendingAction: pending,
    output: output({
      reply: `Quý khách muốn hủy ${describe(item)}? Thao tác này không hoàn tác được. Bấm "Xác nhận hủy lịch" trong ${kunCancelConfirmationMinutes} phút tới để hủy, hoặc "Không hủy nữa" để giữ lịch.`,
      intent: "APPOINTMENT_CANCEL",
      state: "AWAITING_CONFIRMATION",
      nextStep: "CONFIRM_ACTION",
      draft: input.draft,
      results: appointmentCards([item], now, "Lịch sẽ hủy"),
      suggestedActions: [
        { type: "CONFIRM_CANCEL_APPOINTMENT", label: "Xác nhận hủy lịch", payload: { nonce: pending.nonce } },
        { type: "DISMISS_PENDING_ACTION", label: "Không hủy nữa", payload: {} },
      ],
    }),
  };
};

class AppointmentFlow {
  async handle(input: FlowInput): Promise<AppointmentFlowResult> {
    const now = input.now ?? new Date();
    if (!input.actor) return loginRequired(input.operation, input.draft);

    if (input.action?.type === "DISMISS_PENDING_ACTION") {
      return {
        personal: false,
        pendingAction: null,
        output: output({ reply: "Kun giữ nguyên lịch hẹn của Quý khách, không hủy gì cả.", intent: "APPOINTMENT_CANCEL", state: "BOOKING_GUIDE", draft: input.draft, suggestedActions: [LOOKUP_PORTAL_ACTION] }),
      };
    }
    if (input.action?.type === "CONFIRM_CANCEL_APPOINTMENT") return this.confirmCancel(input, now);
    if (input.action?.type === "SELECT_APPOINTMENT") return this.selectForCancel(input, now);

    if (input.operation === "CANCEL_APPOINTMENT") return this.startCancel(input, now);
    if (input.operation === "RESCHEDULE_APPOINTMENT") return this.reschedule(input, now);
    return this.lookup(input, now);
  }

  private async lookup(input: FlowInput, now: Date): Promise<AppointmentFlowResult> {
    const items = await ownAppointments(input.actor!.userId);
    const mention = mentionOf(items, input, now);
    const found = !mention.said || mention.matches.length > 0;
    const shown = mention.matches.length ? mention.matches : items;
    return {
      personal: true,
      output: output({
        reply: shown.length
          ? found
            ? `Kun tìm thấy ${shown.length} lịch hẹn trong tài khoản của Quý khách. Quý khách mở "Lịch hẹn của tôi" để xem đầy đủ chi tiết và hóa đơn.`
            : "Kun không thấy lịch khớp đúng điều Quý khách nhắc, đây là các lịch gần nhất trong tài khoản."
          : "Tài khoản của Quý khách chưa có lịch hẹn nào. Quý khách muốn đặt lịch khám không?",
        intent: "APPOINTMENT_LOOKUP",
        draft: input.draft,
        results: appointmentCards(shown, now, "Lịch hẹn của Quý khách"),
        suggestedActions: shown.length ? [LOOKUP_PORTAL_ACTION] : [{ type: "VIEW_DEPARTMENTS", label: "Đặt lịch khám", payload: {} }],
      }),
    };
  }

  private async startCancel(input: FlowInput, now: Date): Promise<AppointmentFlowResult> {
    const items = await ownAppointments(input.actor!.userId);
    const candidates = soonestFirst(items.filter((item) => canCancel(item, now)));
    const mention = mentionOf(items, input, now);
    const chosen = soonestFirst(mention.matches.filter((item) => canCancel(item, now)));
    if (chosen.length === 1) return askConfirmation(chosen[0], input, now);
    // Chỉ tự lấy lịch duy nhất còn lại khi người dùng không nhắc gì khác; nhắc mà không khớp thì phải nói ra và để họ chọn.
    if (!mention.said && !mention.unclear && candidates.length === 1) return askConfirmation(candidates[0], input, now);

    const blocked = !chosen.length ? mention.matches[0] : undefined;
    const note = blocked
      ? `Kun chưa hủy gì: ${describe(blocked)} ${blockedReason(blocked, now)} nên không tự hủy được.`
      : mention.said && !chosen.length
        ? "Kun chưa hủy gì vì không thấy lịch khớp điều Quý khách nhắc."
        : "";
    if (!candidates.length) {
      return {
        personal: Boolean(blocked),
        pendingAction: null,
        output: output({
          reply: `${note || "Hiện Quý khách không có lịch nào còn tự hủy được (lịch đã quá mốc khóa hủy hoặc đang được khám thì cần nhân viên hỗ trợ)."}${note ? " Hiện cũng không còn lịch nào tự hủy được, cần hỗ trợ thì Quý khách liên hệ nhân viên nhé." : ""}`,
          intent: "APPOINTMENT_CANCEL",
          draft: input.draft,
          suggestedActions: [LOOKUP_PORTAL_ACTION, CONTACT_STAFF_ACTION],
        }),
      };
    }
    const options = chosen.length ? chosen : candidates;
    return {
      personal: true,
      pendingAction: null,
      output: output({
        reply: note
          ? `${note} Đây là các lịch còn hủy được, Quý khách muốn hủy lịch nào thì chọn nhé.`
          : "Quý khách muốn hủy lịch nào? Chọn một lịch bên dưới, Kun sẽ hỏi xác nhận trước khi hủy.",
        intent: "APPOINTMENT_CANCEL",
        draft: input.draft,
        results: appointmentCards(options, now, "Lịch có thể hủy"),
        suggestedActions: options.slice(0, 3).map((item) => ({
          type: "SELECT_APPOINTMENT" as const,
          label: `Hủy ${item.startTime} ${formatDateLabel(dateOf(item))}`,
          payload: { appointmentId: item.id },
        })),
      }),
    };
  }

  private async selectForCancel(input: FlowInput, now: Date): Promise<AppointmentFlowResult> {
    const appointmentId = String(input.action?.payload?.appointmentId ?? "");
    const item = await this.findOwned(input.actor!.userId, appointmentId);
    if (!item) return this.notFound(input);
    if (!canCancel(item, now)) return this.notCancellable(item, input, now);
    return askConfirmation(item, input, now);
  }

  private async confirmCancel(input: FlowInput, now: Date): Promise<AppointmentFlowResult> {
    const nonce = String(input.action?.payload?.nonce ?? "");
    const pending = input.session.pendingAction;
    // Xác nhận chỉ hợp lệ khi khớp đúng thao tác đang chờ của phiên này, tài khoản này, còn hạn. Nút cũ, nút của phiên khác,
    // bấm lần hai đều rơi vào đây và không làm gì thêm (idempotent).
    const valid =
      pending &&
      pending.nonce === nonce &&
      pending.userId === input.actor!.userId &&
      pending.sessionId === input.session.id &&
      new Date(pending.expiresAt).getTime() > now.getTime();
    if (!valid) {
      const expired = pending && pending.nonce === nonce && new Date(pending.expiresAt).getTime() <= now.getTime();
      return {
        personal: false,
        pendingAction: expired ? null : undefined,
        output: output({
          reply: expired
            ? "Yêu cầu xác nhận đã hết hạn nên Kun chưa hủy gì. Nếu vẫn muốn hủy, Quý khách nói lại với Kun nhé."
            : "Yêu cầu hủy này không còn hiệu lực (đã xử lý hoặc đã được thay bằng yêu cầu khác), nên Kun không hủy thêm gì.",
          intent: "APPOINTMENT_CANCEL",
          draft: input.draft,
          suggestedActions: [LOOKUP_PORTAL_ACTION],
        }),
      };
    }
    // Giành quyền thực hiện bằng cách xóa thao tác chờ có điều kiện theo mã: hai lần bấm đồng thời chỉ một lần đi tiếp.
    if (!(await claimPendingAction(input.session.id, nonce))) {
      return {
        personal: false,
        pendingAction: null,
        output: output({ reply: "Yêu cầu hủy này đang hoặc đã được xử lý rồi.", intent: "APPOINTMENT_CANCEL", draft: input.draft, suggestedActions: [LOOKUP_PORTAL_ACTION] }),
      };
    }

    // Kiểm lại ngay trước khi hủy: lịch có thể đã đổi trạng thái hoặc qua mốc khóa hủy trong lúc chờ xác nhận.
    const item = await this.findOwned(input.actor!.userId, pending.appointmentId);
    if (!item) return { ...this.notFound(input), pendingAction: null };
    if (!canCancel(item, now)) return { ...this.notCancellable(item, input, now), pendingAction: null };

    try {
      const cancelled = await PatientPortalService.cancelAppointment(input.actor!.userId, item.id, CANCEL_REASON);
      return {
        personal: true,
        pendingAction: null,
        mutated: true,
        output: output({
          reply: `Kun đã hủy ${describe(cancelled)}. Quý khách sẽ nhận thông báo xác nhận trong tài khoản. Nếu cần, Quý khách có thể đặt lịch mới bất cứ lúc nào.`,
          intent: "APPOINTMENT_CANCEL",
          draft: input.draft,
          results: appointmentCards([cancelled], now, "Lịch đã hủy"),
          suggestedActions: [{ type: "VIEW_DEPARTMENTS", label: "Đặt lịch mới", payload: {} }, LOOKUP_PORTAL_ACTION],
        }),
      };
    } catch (error) {
      // Lỗi nghiệp vụ (quá mốc khóa hủy, trạng thái vừa đổi) có thông báo dành cho người dùng; lỗi khác để tầng trên xử lý.
      if (!(error instanceof AppError) || error.statusCode >= 500) throw error;
      return {
        personal: false,
        pendingAction: null,
        output: output({ reply: `${error.message}`, intent: "APPOINTMENT_CANCEL", draft: input.draft, suggestedActions: [LOOKUP_PORTAL_ACTION, CONTACT_STAFF_ACTION] }),
      };
    }
  }

  /** Đổi giờ làm ở cổng người khám (có đối chiếu giờ cũ và mới), không làm trong khung chat. */
  private async reschedule(input: FlowInput, now: Date): Promise<AppointmentFlowResult> {
    const items = await ownAppointments(input.actor!.userId);
    const chosen = mentionOf(items, input, now).matches.filter((item) => canCancel(item, now));
    const candidates = soonestFirst(chosen.length ? chosen : items.filter((item) => canCancel(item, now)));
    return {
      personal: candidates.length > 0,
      output: output({
        reply:
          "Quý khách tự đổi giờ khám với cùng bác sĩ trong cổng người khám: mở chi tiết lịch hẹn rồi chọn Đổi lịch (còn trong hạn và còn lượt). Cần đổi bác sĩ hoặc không thấy nút này thì liên hệ nhân viên kèm mã đặt lịch.",
        intent: "APPOINTMENT_RESCHEDULE",
        draft: input.draft,
        results: appointmentCards(candidates, now, "Lịch sắp tới của Quý khách"),
        suggestedActions: [CONTACT_STAFF_ACTION, LOOKUP_PORTAL_ACTION],
      }),
    };
  }

  private async findOwned(patientId: string, appointmentId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(appointmentId)) return null;
    try {
      return await PatientPortalService.getAppointment(patientId, appointmentId);
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 404) return null;
      throw error;
    }
  }

  private notFound(input: FlowInput): AppointmentFlowResult {
    return {
      personal: false,
      output: output({ reply: "Kun không tìm thấy lịch này trong tài khoản của Quý khách.", intent: "APPOINTMENT_CANCEL", draft: input.draft, suggestedActions: [LOOKUP_PORTAL_ACTION] }),
    };
  }

  private notCancellable(item: PortalAppointment, input: FlowInput, now: Date): AppointmentFlowResult {
    return {
      personal: true,
      output: output({
        reply: `Lịch ${item.bookingCode} ${blockedReason(item, now)}. Quý khách liên hệ nhân viên để được hỗ trợ nhé.`,
        intent: "APPOINTMENT_CANCEL",
        draft: input.draft,
        results: appointmentCards([item], now, "Lịch hẹn"),
        suggestedActions: [CONTACT_STAFF_ACTION, LOOKUP_PORTAL_ACTION],
      }),
    };
  }
}

export default new AppointmentFlow();
