import { roleHasAnyPermission } from "../rbac.service.js";
import { loadViewerPermissions, redactAppointmentBilling } from "../dataVisibility.js";
import { Prisma } from "../../../generated/prisma/client.js";
import type { AppointmentStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../config/prisma.js";
import { declaredAllergies } from "../../utils/allergy.js";
import { AppError } from "../../utils/appError.js";
import { appointmentGroupOf, pastDueWhere, type AppointmentGroup } from "../../utils/appointmentValidity.js";
import { getVietnamNowParts, getVietnamToday, parseDateOnly } from "../../utils/time.js";
import {
  appointmentSelect,
  flattenPatientInfo,
  maskClinicalFields,
  normalizeOptionalString,
  parseOptionalDate,
  type Actor,
  type UpdateAppointmentPatientInfoInput,
} from "./appointment.shared.js";
import { AppointmentServiceSupport } from "./appointment.support.js";
// Hàng đợi "Cần xử lý": lịch chưa xong, ca đang làm lên đầu rồi đến người đã đến chờ, lịch đã xác nhận, lịch chờ xác nhận.
const ACTIVE_STATUS_ORDER: AppointmentStatus[] = ["IN_PROGRESS", "CHECKED_IN", "CONFIRMED", "PENDING_CONFIRM"];
const INACTIVE_STATUSES: AppointmentStatus[] = ["CANCELLED_BY_PATIENT", "CANCELLED_BY_DOCTOR", "CANCELLED_BY_ADMIN", "RESCHEDULED"];
const BY_TIME: Prisma.AppointmentOrderByWithRelationInput[] = [{ startTime: "asc" }, { createdAt: "asc" }];
const BY_DATE_ASC: Prisma.AppointmentOrderByWithRelationInput[] = [{ appointmentDate: "asc" }, ...BY_TIME];
const BY_DATE_DESC: Prisma.AppointmentOrderByWithRelationInput[] = [{ appointmentDate: "desc" }, ...BY_TIME];
type Segment = { where: Prisma.AppointmentWhereInput; orderBy: Prisma.AppointmentOrderByWithRelationInput[] };

// Mọi phản hồi lịch hẹn của dashboard (danh sách, chi tiết VÀ kết quả các thao tác xác nhận, hủy, đổi lịch, check-in, bắt đầu,
// hoàn tất, vắng mặt) đi qua đây để che dữ liệu theo quyền: dị ứng/tiền sử cần record.view, hóa đơn cần invoice.view.
export const presentDashboardAppointment = async <
  T extends { allergies?: string | null; medicalHistory?: unknown; familyHistory?: unknown; invoice?: { id: string; invoiceCode: string; status: string } | null; status: AppointmentStatus; appointmentDate: Date; endTime: string },
>(
  role: string | undefined,
  appointment: T,
): Promise<T & { timeGroup: AppointmentGroup; allergyAlert: string | null }> => {
  const canViewClinical = await roleHasAnyPermission(role, ["record.view"]);
  const visible = canViewClinical ? appointment : maskClinicalFields(appointment);
  return {
    ...redactAppointmentBilling(visible, await loadViewerPermissions(role)),
    timeGroup: appointmentGroupOf(appointment),
    // Lấy từ bản đã che theo quyền. Chỉ có giá trị khi khai dị ứng thật; ô "Dị ứng" vẫn hiện đúng chữ đã khai.
    allergyAlert: declaredAllergies(visible.allergies),
  };
};

export class AppointmentDashboardUseCases extends AppointmentServiceSupport {
  async dashboardList(
    query: {
      status?: AppointmentStatus;
      doctorId?: string;
      date?: string;
      phone?: string;
      bookingCode?: string;
      /** Tìm gần đúng theo mã lịch, số điện thoại hoặc tên người khám (gõ đến đâu lọc đến đó). */
      q?: string;
      billingState?: "PENDING_INVOICE" | "HAS_INVOICE";
      /** ACTIVE: lịch còn việc phải làm (xem listActiveQueue). UPCOMING: từ ngày mai. OVERDUE: quá giờ mà chưa đóng. */
      view?: "ACTIVE" | "UPCOMING" | "OVERDUE";
      /** created: lịch mới đặt trước. */
      sort?: "created";
      page?: number;
      limit?: number;
    },
    actor: Actor,
  ) {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;
    const searchTerm = query.q?.trim() || undefined;

    const view = query.status ? undefined : query.view;
    const where: Prisma.AppointmentWhereInput = {
      status: view ? { in: ACTIVE_STATUS_ORDER } : query.status,
      doctorId: query.doctorId,
      appointmentDate: query.date ? parseDateOnly(query.date) : undefined,
      patientPhone: query.phone ? { contains: query.phone } : undefined,
      bookingCode: query.bookingCode,
      AND: searchTerm
        ? [{ OR: [{ bookingCode: { contains: searchTerm, mode: "insensitive" as const } }, { patientPhone: { contains: searchTerm, mode: "insensitive" as const } }, { patientName: { contains: searchTerm, mode: "insensitive" as const } }] }]
        : undefined,
      invoice:
        query.billingState === "PENDING_INVOICE"
          ? { is: null }
          : query.billingState === "HAS_INVOICE"
            ? { isNot: null }
            : undefined,
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const list = query.sort === "created" ? this.listByCreated : view === "ACTIVE" ? this.listActiveQueue : view === "UPCOMING" ? this.listUpcoming : view === "OVERDUE" ? this.listOverdue : this.listByDate;
    const { items, total } = await list.call(this, where, skip, limit);

    return {
      items: await Promise.all(items.map((item) => presentDashboardAppointment(actor.role, item))),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Lịch vừa đặt lên đầu. Lịch chưa xác thực OTP chỉ hiện khi lọc đúng trạng thái đó.
  private async listByCreated(where: Prisma.AppointmentWhereInput, skip: number, take: number) {
    const filtered: Prisma.AppointmentWhereInput = where.status ? where : { ...where, status: { not: "PENDING_OTP" } };
    return this.listSegments(filtered, [{ where: {}, orderBy: [{ createdAt: "desc" }] }], skip, take);
  }

  // Danh sách thường: hôm nay trước (lịch đã hủy, đã đổi xuống cuối ngày), rồi ngày sắp tới gần nhất, cuối cùng là ngày đã qua.
  // Đã lọc một ngày thì chỉ cần đẩy lịch hủy, đổi xuống cuối.
  private async listByDate(where: Prisma.AppointmentWhereInput, skip: number, take: number) {
    const today = getVietnamToday();
    const day = where.appointmentDate ?? today;
    const sameDay: Segment[] = [
      { where: { appointmentDate: day, status: { notIn: INACTIVE_STATUSES } }, orderBy: BY_TIME },
      { where: { appointmentDate: day, status: { in: INACTIVE_STATUSES } }, orderBy: BY_TIME },
    ];
    const segments: Segment[] = where.appointmentDate
      ? sameDay
      : [
          ...sameDay,
          { where: { appointmentDate: { gt: today } }, orderBy: BY_DATE_ASC },
          { where: { appointmentDate: { lt: today } }, orderBy: BY_DATE_DESC },
        ];
    return this.listSegments(where, segments, skip, take);
  }

  // Hàng đợi "Cần xử lý": hôm nay (đang khám, đã đến, đã xác nhận, chờ xác nhận), rồi quá hạn, rồi sắp tới.
  private async listActiveQueue(where: Prisma.AppointmentWhereInput, skip: number, take: number) {
    const today = getVietnamToday();
    const todayOnly: Segment[] = ACTIVE_STATUS_ORDER.map((status) => ({
      where: { appointmentDate: today, status },
      orderBy: BY_TIME,
    }));
    return this.listSegments(
      where,
      [
        ...todayOnly,
        { where: { appointmentDate: { lt: today } }, orderBy: BY_DATE_DESC },
        { where: { appointmentDate: { gt: today } }, orderBy: BY_DATE_ASC },
      ],
      skip,
      take,
    );
  }

  private async listUpcoming(where: Prisma.AppointmentWhereInput, skip: number, take: number) {
    return this.listSegments(where, [{ where: { appointmentDate: { gt: getVietnamToday() } }, orderBy: BY_DATE_ASC }], skip, take);
  }

  private async listOverdue(where: Prisma.AppointmentWhereInput, skip: number, take: number) {
    return this.listSegments(where, [{ where: pastDueWhere(), orderBy: BY_DATE_DESC }], skip, take);
  }

  // Thứ tự gồm nhiều đoạn nối tiếp mà một ORDER BY của Prisma không diễn tả được: đếm từng đoạn rồi chỉ đọc phần rơi vào trang.
  private async listSegments(base: Prisma.AppointmentWhereInput, segments: Segment[], skip: number, take: number) {
    const filters = segments.map((segment) => ({ AND: [base, segment.where] }));
    const counts = await prisma.$transaction(filters.map((filter) => prisma.appointment.count({ where: filter })));
    const items: Prisma.AppointmentGetPayload<{ select: typeof appointmentSelect }>[] = [];
    let offset = skip;
    for (const [index, segment] of segments.entries()) {
      if (items.length >= take) break;
      if (offset >= counts[index]) {
        offset -= counts[index];
        continue;
      }
      items.push(
        ...(await prisma.appointment.findMany({
          where: filters[index],
          select: appointmentSelect,
          orderBy: segment.orderBy,
          skip: offset,
          take: take - items.length,
        })),
      );
      offset = 0;
    }
    return { items: items.map(flattenPatientInfo), total: counts.reduce((sum, count) => sum + count, 0) };
  }

  async dashboardGetById(id: string, actor: Actor) {
    const where: Prisma.AppointmentWhereInput = { id };

    if (actor.role === "DOCTOR") {
      where.doctor = { userId: actor.userId };
    }

    const appointment = await prisma.appointment.findFirst({
      where,
      select: appointmentSelect,
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    return presentDashboardAppointment(actor.role, flattenPatientInfo(appointment));
  }

  async updatePatientInfo(
    id: string,
    input: UpdateAppointmentPatientInfoInput,
    actor: Actor,
  ) {
    if (actor.role === "DOCTOR") {
      throw new AppError(
        "Bác sĩ không có quyền cập nhật thông tin tiếp nhận",
        403,
      );
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        patientId: true,
        dependentProfileId: true,
        invoice: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    if (appointment.invoice) {
      throw new AppError(
        "Không thể cập nhật thông tin khi lịch hẹn đã có hóa đơn",
        400,
      );
    }

    if (
      [
        "PENDING_OTP",
        "CANCELLED_BY_ADMIN",
        "CANCELLED_BY_DOCTOR",
        "CANCELLED_BY_PATIENT",
        "NO_SHOW",
      ].includes(appointment.status)
    ) {
      throw new AppError(
        "Chỉ cập nhật thông tin tiếp nhận cho lịch đã xác thực và chưa hủy",
        400,
      );
    }

    const patientDateOfBirth =
      input.dateOfBirth === undefined
        ? undefined
        : parseOptionalDate(input.dateOfBirth);

    if (
      patientDateOfBirth &&
      patientDateOfBirth >= parseDateOnly(getVietnamNowParts().date)
    ) {
      throw new AppError("Ngày sinh phải nhỏ hơn ngày hiện tại", 400);
    }

    const hasBHYT = input.hasBHYT;
    // Email của lịch chỉ là liên hệ chụp lại; email của TÀI KHOẢN là định danh nên không đổi ở đây.
    const appointmentData: Prisma.AppointmentUpdateInput = {
      patientName: input.patientName,
      patientEmail: input.patientEmail?.trim().toLowerCase(),
      bhytDiscount: hasBHYT === false ? 0 : undefined,
    };
    const infoData: Prisma.AppointmentPatientInfoUpdateInput = {
      gender: input.gender,
      dateOfBirth: patientDateOfBirth,
      cccd: normalizeOptionalString(input.cccd),
      address: normalizeOptionalString(input.address),
      hasBHYT,
      healthInsuranceCode:
        hasBHYT === false
          ? null
          : normalizeOptionalString(input.healthInsuranceCode),
      registeredHospital:
        hasBHYT === false
          ? null
          : normalizeOptionalString(input.registeredHospital),
      allergies: normalizeOptionalString(input.allergies),
      medicalHistory: normalizeOptionalString(input.medicalHistory),
      familyHistory: normalizeOptionalString(input.familyHistory),
    };

    return prisma.$transaction(async (tx) => {
      const current = await tx.appointment.findUniqueOrThrow({
        where: { id },
        select: {
          estimatedPrice: true,
          serviceFee: true,
        },
      });

      if (hasBHYT === false) {
        appointmentData.finalAmount =
          current.estimatedPrice + current.serviceFee;
      }

      if (appointment.dependentProfileId) {
        await tx.dependentProfile.update({
          where: { id: appointment.dependentProfileId },
          data: {
            fullName: input.patientName,
            email: normalizeOptionalString(input.patientEmail),
            gender: input.gender,
            dateOfBirth: patientDateOfBirth,
            cccd: normalizeOptionalString(input.cccd),
            address: normalizeOptionalString(input.address),
            hasBHYT,
            healthInsuranceCode:
              hasBHYT === false
                ? null
                : normalizeOptionalString(input.healthInsuranceCode),
            registeredHospital:
              hasBHYT === false
                ? null
                : normalizeOptionalString(input.registeredHospital),
            allergies: normalizeOptionalString(input.allergies),
            medicalHistory: normalizeOptionalString(input.medicalHistory),
            familyHistory: normalizeOptionalString(input.familyHistory),
          },
        });
      } else {
      await tx.user.update({
        where: { id: appointment.patientId },
        data: {
          fullName: input.patientName,
        },
      });

      await tx.patientProfile.upsert({
        where: { userId: appointment.patientId },
        update: {
          gender: input.gender,
          dateOfBirth: patientDateOfBirth,
          cccd: normalizeOptionalString(input.cccd),
          address: normalizeOptionalString(input.address),
          hasBHYT,
          healthInsuranceCode:
            hasBHYT === false
              ? null
              : normalizeOptionalString(input.healthInsuranceCode),
          registeredHospital:
            hasBHYT === false
              ? null
              : normalizeOptionalString(input.registeredHospital),
          allergies: normalizeOptionalString(input.allergies),
          medicalHistory: normalizeOptionalString(input.medicalHistory),
          familyHistory: normalizeOptionalString(input.familyHistory),
        },
        create: {
          userId: appointment.patientId,
          gender: input.gender,
          dateOfBirth: patientDateOfBirth,
          cccd: normalizeOptionalString(input.cccd),
          address: normalizeOptionalString(input.address),
          hasBHYT: hasBHYT ?? false,
          healthInsuranceCode:
            hasBHYT === false
              ? null
              : normalizeOptionalString(input.healthInsuranceCode),
          registeredHospital:
            hasBHYT === false
              ? null
              : normalizeOptionalString(input.registeredHospital),
          allergies: normalizeOptionalString(input.allergies),
          medicalHistory: normalizeOptionalString(input.medicalHistory),
          familyHistory: normalizeOptionalString(input.familyHistory),
        },
      });
      }

      await tx.appointmentPatientInfo.update({
        where: { appointmentId: id },
        data: infoData,
      });

      return flattenPatientInfo(
        await tx.appointment.update({
          where: { id },
          data: appointmentData,
          select: appointmentSelect,
        }),
      );
    });
  }
}
