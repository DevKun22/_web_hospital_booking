import type { Role } from "../../generated/prisma/enums.js";
import AppointmentService from "./appointment.service.js";
import DoctorTimeSlotService from "./doctorTimeSlot.service.js";
import MedicalRecordService from "./medicalRecord.service.js";

type DashboardActor = {
  userId: string;
  role: Role;
};

class DashboardStatisticsService {
  // Web và app bác sĩ hỏi lại mỗi 30 giây: chỉ đọc đúng phần màn hình cần, số đếm lấy bằng câu đếm chứ không tải danh sách.
  async getDoctorWorkspace(date: string, actor: DashboardActor) {
    const [todayAppointments, overdue, records, freeSlots] = await Promise.all([
      AppointmentService.dashboardDay(date, actor),
      AppointmentService.countOverdue(actor),
      MedicalRecordService.unfinishedSummary(actor, 5),
      DoctorTimeSlotService.countFree(date, actor),
    ]);

    return {
      todayAppointments,
      unfinishedRecords: records.items,
      counts: { overdue, draftRecords: records.drafts, unfinished: records.total, freeSlots },
    };
  }
}

export default new DashboardStatisticsService();
