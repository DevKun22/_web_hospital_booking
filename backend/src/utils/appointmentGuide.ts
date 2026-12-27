import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { appointmentGroupOf } from "./appointmentValidity.js";
import { getVietnamNowParts, getVietnamToday, toDateOnly } from "./time.js";

// Màn chi tiết lịch khám nói gì ở từng trạng thái: một lời nhắc, một nút chính và phần nào còn đáng hiện.
// Tính một lần ở đây; web và app chỉ trình bày lại nên không nơi nào nói khác nơi nào.

/** WAITING: chưa đến khám. AT_CLINIC: đã tới quầy. DONE: khám xong. OVERDUE: quá giờ mà chưa ghi nhận. CLOSED: đã hủy, không đến hoặc đã đổi. */
export type AppointmentPhase = "WAITING" | "AT_CLINIC" | "DONE" | "OVERDUE" | "CLOSED";

export type AppointmentGuideAction =
  | { kind: "VISIT_CODE"; label: string; targetId: null }
  | { kind: "INVOICE" | "PRESCRIPTION" | "RECORD" | "APPOINTMENT"; label: string; targetId: string }
  | { kind: "REBOOK"; label: string; targetId: null };

export type AppointmentGuide = {
  phase: AppointmentPhase;
  message: string;
  action: AppointmentGuideAction | null;
  /** Các bước của lịch và bước đang ở; null khi lịch không còn theo tiến trình này. */
  progress: { steps: readonly string[]; current: number } | null;
  /** Cần mang theo; chỉ có khi còn chờ tới khám. */
  preparation: { id: string; title: string; description: string }[];
};

type Visit = { status: AppointmentStatus; appointmentDate: Date; startTime: string; endTime: string; cancelledReason: string | null; hasBHYT: boolean };
type Context = {
  checkedInAt: Date | null;
  /** Lịch mới khi lịch này đã được đổi. */
  movedTo: { id: string; appointmentDate: Date; startTime: string } | null;
  recordId: string | null;
  todos: { title: string; hint: string; target: { kind: "invoice" | "prescription"; id: string } }[];
};

export const APPOINTMENT_STEPS = ["Đặt lịch", "Xác nhận", "Tiếp nhận", "Khám", "Khám xong"] as const;

const DAY_MS = 24 * 3_600_000;
const dateText = (date: Date) => toDateOnly(date).split("-").reverse().join("/");

const daysLeft = (item: Visit, now: Date) => {
  const days = Math.round((item.appointmentDate.getTime() - getVietnamToday(now).getTime()) / DAY_MS);
  return days <= 0 ? `Hôm nay, ${item.startTime}` : days === 1 ? `Ngày mai, ${item.startTime}` : `Còn ${days} ngày`;
};

// Mã từng mục được app dùng để nhớ mục đã đánh dấu trên máy, nên không đổi mã khi sửa chữ.
const preparationOf = (hasBHYT: boolean) => [
  { id: "identity_document", title: "Giấy tờ tùy thân", description: "CCCD hoặc giấy tờ định danh còn hiệu lực." },
  { id: "booking_information", title: "Mã khám", description: "Mở sẵn mã khám và mang điện thoại đã dùng khi đặt lịch." },
  ...(hasBHYT ? [{ id: "health_insurance", title: "Thẻ BHYT", description: "Mang thẻ và giấy chuyển tuyến nếu trường hợp của bạn cần." }] : []),
  { id: "previous_medical_documents", title: "Hồ sơ y tế liên quan", description: "Đơn thuốc, kết quả xét nghiệm hoặc chẩn đoán cũ nếu có." },
  { id: "arrive_early", title: "Đến sớm", description: "Nên có mặt trước giờ khám để làm thủ tục." },
];

const at = (current: number) => ({ steps: APPOINTMENT_STEPS, current });
const rebook: AppointmentGuideAction = { kind: "REBOOK", label: "Đặt lại lịch", targetId: null };
const visitCode: AppointmentGuideAction = { kind: "VISIT_CODE", label: "Mã khám", targetId: null };

const doneGuide = ({ todos, recordId }: Context): Omit<AppointmentGuide, "preparation"> => {
  const [first] = todos;
  const action: AppointmentGuideAction | null = first
    ? {
        kind: first.target.kind === "invoice" ? "INVOICE" : "PRESCRIPTION",
        label: first.target.kind === "invoice" ? "Mở hóa đơn" : "Mở đơn thuốc",
        targetId: first.target.id,
      }
    : recordId
      ? { kind: "RECORD", label: "Xem kết quả khám", targetId: recordId }
      : null;
  const message = first
    ? `${recordId ? "Đã có kết quả khám. " : ""}Còn ${todos.length} việc${todos.length === 1 ? `: ${first.title}. ${first.hint}` : ""}.`
    : recordId
      ? "Đã có kết quả khám."
      : "Buổi khám đã xong. Kết quả sẽ hiện ở đây khi bác sĩ công bố.";
  return { phase: "DONE", message, action, progress: null };
};

const stateOf = (item: Visit, context: Context, now: Date): Omit<AppointmentGuide, "preparation"> => {
  const group = appointmentGroupOf(item, now);
  if (group === "DONE") return doneGuide(context);
  if (group === "OVERDUE" || group === "UNCLOSED") {
    return {
      phase: "OVERDUE",
      message: "Lịch đã qua giờ khám. Nếu bạn đã đến khám, hãy liên hệ cơ sở khám để được ghi nhận.",
      action: group === "OVERDUE" ? rebook : null,
      progress: null,
    };
  }
  if (group === "MOVED") {
    const { movedTo } = context;
    return {
      phase: "CLOSED",
      message: movedTo ? `Đã chuyển sang ${movedTo.startTime} ngày ${dateText(movedTo.appointmentDate)}.` : "Lịch này đã được đổi sang lịch khác.",
      action: movedTo ? { kind: "APPOINTMENT", label: "Xem lịch mới", targetId: movedTo.id } : null,
      progress: null,
    };
  }
  if (group === "NO_SHOW") {
    return { phase: "CLOSED", message: "Cơ sở khám ghi nhận bạn không đến. Nếu có nhầm lẫn, hãy liên hệ cơ sở khám.", action: rebook, progress: null };
  }
  if (group === "CANCELLED") {
    const reason = item.cancelledReason?.trim();
    return { phase: "CLOSED", message: reason ? `Lý do: ${reason}` : "Lịch này không còn hiệu lực.", action: rebook, progress: null };
  }
  switch (item.status) {
    case "PENDING_OTP":
      return { phase: "WAITING", message: "Lịch chưa xác thực bằng mã OTP nên có thể tự hết hạn.", action: null, progress: at(0) };
    case "PENDING_CONFIRM":
      return { phase: "WAITING", message: "Cơ sở khám sẽ xác nhận lịch của bạn.", action: visitCode, progress: at(0) };
    case "CHECKED_IN":
      return {
        phase: "AT_CLINIC",
        message: `Đã tiếp nhận${context.checkedInAt ? ` lúc ${getVietnamNowParts(context.checkedInAt).time}` : ""}. Chờ bác sĩ gọi vào khám.`,
        action: null,
        progress: at(2),
      };
    case "IN_PROGRESS":
      return { phase: "AT_CLINIC", message: "Buổi khám đang diễn ra.", action: null, progress: at(3) };
    default:
      return { phase: "WAITING", message: `${daysLeft(item, now)}. Đưa mã khám khi đến quầy tiếp nhận.`, action: visitCode, progress: at(1) };
  }
};

export const appointmentGuideOf = (item: Visit, context: Context, now = new Date()): AppointmentGuide => {
  const state = stateOf(item, context, now);
  return { ...state, preparation: state.phase === "WAITING" ? preparationOf(item.hasBHYT) : [] };
};
