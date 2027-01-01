import type { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { cancelDeadlineOf, isPatientChangeDeadlineReached } from "../../utils/cancelDeadline.js";
import BookingWindowService from "../bookingWindow.service.js";
import PolicyService from "../policy.service.js";
import BookingLimits from "./bookingLimits.js";

// Quy tắc người khám TỰ đổi giờ (nhân viên đổi hộ không bị các giới hạn này): chỉ lịch đã xác nhận, trước cùng mốc với hạn tự hủy,
// tối đa `maxPatientReschedules` lần trên một chuỗi lịch (0 là tắt), giờ mới không trùng lịch khác của cùng người khám.

type DatabaseClient = Prisma.TransactionClient | typeof prisma;
type Current = {
  id: string;
  patientId: string;
  dependentProfileId: string | null;
  doctorId: string;
  appointmentDate: Date;
  startTime: string;
};

const MAX_CHAIN = 20;

/** Số lần chính người khám đã đổi trên chuỗi lịch này. Mỗi lần đổi ghi hai dòng nhật ký (lịch cũ và lịch mới), đều nằm trong chuỗi. */
const usedCount = async (client: DatabaseClient, appointmentId: string) => {
  const chain: string[] = [];
  let next: string | null = appointmentId;
  while (next && chain.length < MAX_CHAIN) {
    chain.push(next);
    const row: { rescheduledFromId: string | null } | null = await client.appointment.findUnique({
      where: { id: next },
      select: { rescheduledFromId: true },
    });
    next = row?.rescheduledFromId ?? null;
  }
  if (chain.length === 1) return 0;
  const logs = await client.auditLog.count({
    where: { targetType: "APPOINTMENT", action: "APPOINTMENT_RESCHEDULED", actorRole: "PATIENT", targetId: { in: chain } },
  });
  return Math.ceil(logs / 2);
};

const PatientReschedule = {
  /** Trạng thái để giao diện hiện nút: còn mấy lượt và đổi được đến lúc nào. Lịch không đổi được thì trả null. */
  async stateOf(
    appointment: { id: string; status: string; appointmentDate: Date; startTime: string },
    client: DatabaseClient = prisma,
  ) {
    if (appointment.status !== "CONFIRMED") return null;
    const { patientCancelCutoffHours, maxPatientReschedules } = await PolicyService.get();
    if (maxPatientReschedules === 0) return null;
    const used = await usedCount(client, appointment.id);
    return {
      remaining: Math.max(maxPatientReschedules - used, 0),
      limit: maxPatientReschedules,
      deadline: cancelDeadlineOf(appointment, patientCancelCutoffHours),
    };
  },

  /** Gọi trong giao dịch đổi lịch, sau khi đã khóa theo tài khoản. */
  async assertAllowed(
    tx: Prisma.TransactionClient,
    current: Current,
    /** startTime và endTime là giờ dự kiến của người khám; slotStartTime là giờ mở đầu cả khung. */
    target: { date: Date; slotStartTime: string; startTime: string; endTime: string },
    now = new Date(),
  ) {
    const { patientCancelCutoffHours, maxPatientReschedules } = await PolicyService.get();
    if (maxPatientReschedules === 0) {
      throw new AppError("Đổi giờ trực tuyến đang tắt. Vui lòng liên hệ cơ sở khám.", 409, "PATIENT_RESCHEDULE_DISABLED");
    }
    if (isPatientChangeDeadlineReached(current, patientCancelCutoffHours, now)) {
      throw new AppError("Đã quá hạn tự đổi lịch này. Vui lòng liên hệ cơ sở khám.", 409, "PATIENT_RESCHEDULE_CUTOFF");
    }
    if ((await usedCount(tx, current.id)) >= maxPatientReschedules) {
      throw new AppError(
        `Lịch này đã đổi đủ ${maxPatientReschedules} lần. Vui lòng liên hệ cơ sở khám nếu cần đổi tiếp.`,
        409,
        "PATIENT_RESCHEDULE_LIMIT",
      );
    }
    await BookingWindowService.assertOpen({ date: target.date, startTime: target.slotStartTime });
    await BookingLimits.assertNoClash(
      tx,
      {
        patientId: current.patientId,
        dependentProfileId: current.dependentProfileId,
        doctorId: current.doctorId,
        date: target.date,
        startTime: target.startTime,
        endTime: target.endTime,
      },
      { excludeAppointmentId: current.id, now },
    );
  },
};

export default PatientReschedule;
