import { Prisma } from "../../generated/prisma/client.js";
import type { AppointmentStatus, InvoiceStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { paginationMeta } from "../utils/pagination.js";
import { withoutRepeatedStrength } from "../utils/medicineName.js";
import { parseDateOnly } from "../utils/time.js";
import PatientAppointmentReadRepository from "../repositories/patientAppointmentRead.repository.js";
import AppointmentService, { HEALTH_CONSENT_VERSION } from "./appointment.service.js";
import PolicyService from "./policy.service.js";
import PatientReschedule from "./appointment/patientReschedule.js";
import { activeUntilOf } from "../utils/appointmentValidity.js";
import { appointmentGuideOf } from "../utils/appointmentGuide.js";
import { cancelDeadlineOf } from "../utils/cancelDeadline.js";
import { findOngoingOnlinePayment, withRefundInProgress } from "./invoice.shared.js";
import InvoiceMedicineService from "./invoiceMedicine.service.js";
import { describePrescriptions, PATIENT_VISIBLE_PRESCRIPTION, visitSummaryOf } from "./patientVisit.service.js";

const medicalRecordSelect = {
  id: true,
  recordCode: true,
  symptoms: true,
  diagnosis: true,
  treatment: true,
  status: true,
  publishedAt: true,
  createdAt: true,
  resultPdfUrl: true,
  appointment: {
    select: {
      id: true,
      bookingCode: true,
      patientName: true,
      dependentProfileId: true,
      appointmentDate: true,
      startTime: true,
      endTime: true,
    },
  },
  doctor: {
    select: {
      id: true,
      title: true,
      specialization: true,
      user: { select: { fullName: true, avatar: true } },
      department: { select: { id: true, name: true, slug: true } },
    },
  },
  labResults: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      testName: true,
      resultValue: true,
      unit: true,
      referenceRange: true,
      conclusion: true,
      fileUrl: true,
      createdAt: true,
    },
  },
} satisfies Prisma.MedicalRecordSelect;

const prescriptionSelect = {
  id: true,
  prescriptionCode: true,
  status: true,
  note: true,
  issuedAt: true,
  dispenseStatus: true,
  cancelledAt: true,
  createdAt: true,
  appointment: {
    select: {
      id: true,
      bookingCode: true,
      patientName: true,
      dependentProfileId: true,
      appointmentDate: true,
      startTime: true,
      endTime: true,
    },
  },
  doctor: {
    select: {
      id: true,
      title: true,
      specialization: true,
      user: { select: { fullName: true, avatar: true } },
      department: { select: { name: true } },
    },
  },
  items: {
    orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }],
    select: {
      id: true,
      medicineName: true,
      dosage: true,
      frequency: true,
      duration: true,
      quantity: true,
      unit: true,
      instruction: true,
      sortOrder: true,
      // Kết quả xử lý dòng khi dược sĩ cấp (đã cấp, tự mua, hết hàng) để người khám biết cần mua ngoài thuốc nào.
      fulfillmentStatus: true,
      fulfillmentNote: true,
    },
  },
} satisfies Prisma.PrescriptionSelect;

const invoiceSelect = {
  id: true,
  invoiceCode: true,
  totalAmount: true,
  bhytDiscount: true,
  finalAmount: true,
  insuranceEligibleAmount: true,
  insuranceCoverageRate: true,
  insuranceRouteType: true,
  status: true,
  paymentMethod: true,
  paymentReference: true,
  paidAt: true,
  refundReason: true,
  refundRequestId: true,
  refundAttemptedAt: true,
  refundReference: true,
  refundedAt: true,
  createdAt: true,
  items: {
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      type: true,
      description: true,
      quantity: true,
      unitPrice: true,
      amount: true,
      sortOrder: true,
    },
  },
  // Tiền thuốc phát sinh sau khi hóa đơn chính đã thanh toán; chỉ thu tại quầy.
  supplements: {
    where: { status: { not: "CANCELLED" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      supplementCode: true,
      amount: true,
      status: true,
      paidAt: true,
      items: {
        orderBy: { createdAt: "asc" },
        select: { id: true, description: true, quantity: true, unitPrice: true, amount: true },
      },
    },
  },
  appointment: {
    select: {
      id: true,
      bookingCode: true,
      patientName: true,
      dependentProfileId: true,
      appointmentDate: true,
      startTime: true,
      endTime: true,
      doctor: {
        select: {
          id: true,
          title: true,
          user: { select: { fullName: true } },
        },
      },
      department: { select: { id: true, name: true, slug: true } },
      package: { select: { id: true, name: true, slug: true } },
    },
  },
} satisfies Prisma.InvoiceSelect;

const withSupplementDue = <T extends { status: InvoiceStatus; supplements: { status: string; amount: number }[] }>(invoice: T) => ({
  ...invoice,
  // Hóa đơn chính đã hoàn hoặc hủy thì khoản bổ sung chưa thu không còn đòi nữa.
  supplements: invoice.supplements.filter((item) => invoice.status === "PAID" || item.status !== "UNPAID"),
  supplementDue: invoice.status === "PAID"
    ? invoice.supplements.filter((item) => item.status === "UNPAID").reduce((sum, item) => sum + item.amount, 0)
    : 0,
});

// Tiền thuốc không được cấp của từng hóa đơn: đang chờ cơ sở khám hoàn và đã hoàn.
type PricedLine = { description: string };
const withRefunds = async <T extends Parameters<typeof withRefundInProgress>[0] & { id: string; items: PricedLine[]; supplements: { items: PricedLine[] }[] }>(invoices: T[]) => {
  const ids = invoices.map((invoice) => invoice.id);
  const select = { id: true, description: true, amount: true, refundedAt: true } as const;
  const [pending, mainDone, supplementDone] = await Promise.all([
    InvoiceMedicineService.refundableMedicineLines(prisma, ids),
    prisma.invoiceItem.findMany({ where: { invoiceId: { in: ids }, type: "MEDICINE", refundedAt: { not: null } }, select: { ...select, invoiceId: true } }),
    prisma.invoiceSupplementItem.findMany({ where: { refundedAt: { not: null }, supplement: { invoiceId: { in: ids } } }, select: { ...select, supplement: { select: { invoiceId: true } } } }),
  ]);
  const done = [...mainDone, ...supplementDone.map(({ supplement, ...line }) => ({ ...line, invoiceId: supplement.invoiceId }))];
  return invoices.map((invoice) => {
    const waiting = pending.filter((line) => line.invoiceId === invoice.id);
    const paidBack = done.filter((line) => line.invoiceId === invoice.id);
    const sum = (lines: { amount: number }[]) => lines.reduce((total, line) => total + line.amount, 0);
    const named = <L extends { description: string }>(line: L) => ({ ...line, description: withoutRepeatedStrength(line.description) });
    return {
      ...withRefundInProgress(invoice),
      items: invoice.items.map(named),
      supplements: invoice.supplements.map((supplement) => ({ ...supplement, items: supplement.items.map(named) })),
      refundPending: sum(waiting),
      refunded: sum(paidBack),
      refundLines: [
        ...waiting.map(({ id, description, amount, reason }) => ({ id, description, amount, reason, refundedAt: null })),
        ...paidBack.map(({ id, description, amount, refundedAt }) => ({ id, description, amount, reason: null, refundedAt })),
      ].map(named),
    };
  });
};

const mapMedicalRecord = <T extends { id: string; resultPdfUrl: string | null; labResults: Array<{ id: string; fileUrl: string | null }> }>(record: T) => {
  // Tách đường dẫn tệp ra khỏi kết quả (ghi đè lên T làm kiểu trả về thành never).
  const { resultPdfUrl, ...rest } = record;
  return {
    ...rest,
    resultFile: resultPdfUrl
      ? { available: true, downloadUrl: `/api/v1/me/medical-records/${record.id}/file` }
      : { available: false, downloadUrl: null },
    labResults: record.labResults.map((lab) => ({
      ...lab,
      fileUrl: undefined,
      file: lab.fileUrl
        ? {
            available: true,
            downloadUrl: `/api/v1/me/medical-records/${record.id}/lab-results/${lab.id}/file`,
          }
        : { available: false, downloadUrl: null },
    })),
  };
};

class PatientPortalService {
  async getProfile(patientId: string) {
    const user = await prisma.user.findFirst({
      where: { id: patientId, role: "PATIENT", isActive: true },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        avatar: true,
        isEmailVerified: true,
        patientProfile: {
          select: {
            dateOfBirth: true,
            gender: true,
            cccd: true,
            address: true,
            hasBHYT: true,
            healthInsuranceCode: true,
            registeredHospital: true,
            bloodType: true,
            height: true,
            weight: true,
            allergies: true,
            medicalHistory: true,
            familyHistory: true,
            bloodPressure: true,
            healthConsentAt: true,
            healthConsentVersion: true,
          },
        },
      },
    });
    if (!user) throw new AppError("Không tìm thấy hồ sơ người khám", 404);
    return user;
  }

  async updateProfile(patientId: string, input: Record<string, unknown>) {
    const dateOfBirth =
      typeof input.dateOfBirth === "string"
        ? parseDateOnly(input.dateOfBirth)
        : input.dateOfBirth === null
          ? null
          : undefined;
    const today = parseDateOnly(
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date()),
    );
    if (dateOfBirth && dateOfBirth >= today) {
      throw new AppError("Ngày sinh phải nhỏ hơn ngày hiện tại", 400);
    }

    // Email là định danh đăng nhập (đã xác minh bằng OTP) nên không đổi được qua hồ sơ.
    // Số điện thoại chỉ là thông tin liên hệ (không xác minh, không unique) nên sửa được; null là xóa số.
    const userData = {
      fullName: input.fullName as string | undefined,
      phone: input.phone as string | null | undefined,
    };
    const profileData = {
      dateOfBirth,
      gender: input.gender as "MALE" | "FEMALE" | "OTHER" | null | undefined,
      cccd: input.cccd as string | null | undefined,
      address: input.address as string | null | undefined,
      hasBHYT: input.hasBHYT as boolean | undefined,
      healthInsuranceCode:
        input.hasBHYT === false
          ? null
          : input.healthInsuranceCode as string | null | undefined,
      registeredHospital:
        input.hasBHYT === false
          ? null
          : input.registeredHospital as string | null | undefined,
      bloodType: input.bloodType as string | null | undefined,
      height: input.height as number | null | undefined,
      weight: input.weight as number | null | undefined,
      allergies: input.allergies as string | null | undefined,
      medicalHistory: input.medicalHistory as string | null | undefined,
      familyHistory: input.familyHistory as string | null | undefined,
      bloodPressure: input.bloodPressure as string | null | undefined,
    };

    // Dị ứng, tiền sử bệnh và tiền sử gia đình là dữ liệu sức khỏe: nội dung MỚI hoặc THAY ĐỔI
    // chỉ được lưu khi người dùng đồng ý rõ ràng. Giữ nguyên nội dung đã có (app cũ gửi lại cả
    // hồ sơ mỗi lần lưu), xóa nội dung, hoặc hồ sơ đã có bản ghi đồng ý đúng phiên bản hiện hành
    // thì không đòi lại.
    const healthFields = ["allergies", "medicalHistory", "familyHistory"] as const;

    try {
      await prisma.$transaction(async (tx) => {
        const user = await tx.user.findFirst({
          where: { id: patientId, role: "PATIENT", isActive: true },
          select: { id: true },
        });
        if (!user) throw new AppError("Không tìm thấy hồ sơ người khám", 404);

        const existing = await tx.patientProfile.findUnique({
          where: { userId: patientId },
          select: {
            allergies: true,
            medicalHistory: true,
            familyHistory: true,
            healthConsentVersion: true,
          },
        });
        const sentText = (field: (typeof healthFields)[number]) => {
          const value = input[field];
          return typeof value === "string" ? value.trim() : "";
        };
        const sendsHealthData = healthFields.some((field) => sentText(field) !== "");
        const changesHealthData = healthFields.some(
          (field) => sentText(field) !== "" && sentText(field) !== (existing?.[field] ?? "").trim(),
        );
        const consentedBefore = existing?.healthConsentVersion === HEALTH_CONSENT_VERSION;
        if (changesHealthData && input.healthConsent !== true && !consentedBefore) {
          throw new AppError(
            "Cần đồng ý cho phép cơ sở khám lưu thông tin sức khỏe trước khi cập nhật hồ sơ",
            400,
            "HEALTH_CONSENT_REQUIRED",
          );
        }
        const consentData =
          sendsHealthData && input.healthConsent === true
            ? { healthConsentAt: new Date(), healthConsentVersion: HEALTH_CONSENT_VERSION }
            : undefined;

        await tx.user.update({ where: { id: patientId }, data: userData });
        await tx.patientProfile.upsert({
          where: { userId: patientId },
          update: { ...profileData, ...consentData },
          create: { userId: patientId, ...profileData, ...consentData },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        throw new AppError("Email hoặc CCCD đã thuộc hồ sơ khác", 409, "PATIENT_IDENTITY_CONFLICT");
      }
      throw error;
    }

    return this.getProfile(patientId);
  }

  async listAppointments(patientId: string, input: { page: number; limit: number; status?: AppointmentStatus }) {
    const { items, total } = await PatientAppointmentReadRepository.list({
      patientId,
      ...input,
    });
    // Mốc cuối để tự hủy tính ở máy chủ (chính sách có thể đổi), để app không phải đoán và hiện nút hủy khi máy chủ sẽ từ chối.
    const { patientCancelCutoffHours } = await PolicyService.get();
    return {
      items: items.map((item) => ({
        ...item,
        activeUntil: activeUntilOf(item),
        cancelDeadline: cancelDeadlineOf(item, patientCancelCutoffHours),
      })),
      meta: paginationMeta(input.page, input.limit, total),
    };
  }

  async getAppointment(patientId: string, id: string) {
    const item = await PatientAppointmentReadRepository.findById(patientId, id);
    if (!item) throw new AppError("Không tìm thấy lịch hẹn", 404);
    const [{ patientCancelCutoffHours }, related, movedTo, arrival] = await Promise.all([
      PolicyService.get(),
      visitSummaryOf(patientId, item.id),
      item.status === "RESCHEDULED"
        ? prisma.appointment.findFirst({ where: { rescheduledFromId: item.id, patientId }, orderBy: { createdAt: "desc" }, select: { id: true, appointmentDate: true, startTime: true } })
        : null,
      item.status === "CHECKED_IN"
        ? prisma.auditLog.findFirst({ where: { targetType: "APPOINTMENT", targetId: item.id, action: "APPOINTMENT_CHECKED_IN" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } })
        : null,
    ]);
    return {
      ...item,
      related,
      guide: appointmentGuideOf(item, { checkedInAt: arrival?.createdAt ?? null, movedTo, recordId: related.recordId, todos: related.todos }),
      activeUntil: activeUntilOf(item),
      cancelDeadline: cancelDeadlineOf(item, patientCancelCutoffHours),
      reschedule: await PatientReschedule.stateOf(item),
    };
  }

  async rescheduleAppointment(patientId: string, id: string, input: { timeSlotId: string; reason?: string }) {
    await this.getAppointment(patientId, id);
    const created = await AppointmentService.reschedule(
      id,
      { timeSlotId: input.timeSlotId, reason: input.reason || "Người khám tự đổi giờ" },
      { userId: patientId, role: "PATIENT" },
    );
    return this.getAppointment(patientId, created.id);
  }

  async cancelAppointment(patientId: string, id: string, reason: string) {
    await AppointmentService.cancelByPatient(id, patientId, reason);
    return this.getAppointment(patientId, id);
  }

  async listMedicalRecords(patientId: string, input: { page: number; limit: number }) {
    const where: Prisma.MedicalRecordWhereInput = { patientId, status: "PUBLISHED" };
    const [records, total] = await Promise.all([
      prisma.medicalRecord.findMany({
        where,
        select: medicalRecordSelect,
        orderBy: { publishedAt: "desc" },
        skip: (input.page - 1) * input.limit,
        take: input.limit,
      }),
      prisma.medicalRecord.count({ where }),
    ]);
    return {
      items: records.map(mapMedicalRecord),
      meta: paginationMeta(input.page, input.limit, total),
    };
  }

  async getMedicalRecord(patientId: string, id: string) {
    const record = await prisma.medicalRecord.findFirst({
      where: { id, patientId, status: "PUBLISHED" },
      select: medicalRecordSelect,
    });
    if (!record) throw new AppError("Không tìm thấy kết quả khám", 404);
    const prescriptions = await prisma.prescription.findMany({
      where: { medicalRecordId: record.id, patientId, ...PATIENT_VISIBLE_PRESCRIPTION },
      select: prescriptionSelect,
    });
    return {
      ...mapMedicalRecord(record),
      related: await visitSummaryOf(patientId, record.appointment.id),
      prescriptions: await describePrescriptions(prescriptions),
    };
  }

  /** Chia trang theo lịch khám chứ không theo đơn, để các đơn của một lần khám luôn nằm cùng trang. */
  async listPrescriptions(patientId: string, input: { page: number; limit: number }) {
    const where: Prisma.AppointmentWhereInput = { patientId, prescriptions: { some: PATIENT_VISIBLE_PRESCRIPTION } };
    const [visits, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        select: { id: true },
        orderBy: [{ appointmentDate: "desc" }, { startTime: "desc" }, { id: "desc" }],
        skip: (input.page - 1) * input.limit,
        take: input.limit,
      }),
      prisma.appointment.count({ where }),
    ]);
    const order = visits.map((visit) => visit.id);
    const rows = await prisma.prescription.findMany({
      where: { patientId, appointmentId: { in: order }, ...PATIENT_VISIBLE_PRESCRIPTION },
      select: prescriptionSelect,
    });
    rows.sort((a, b) => order.indexOf(a.appointment.id) - order.indexOf(b.appointment.id));
    return { items: await describePrescriptions(rows), meta: paginationMeta(input.page, input.limit, total) };
  }

  /** Đơn đã hủy vẫn mở được: người khám cần biết không dùng thuốc trong đơn nữa. */
  async getPrescription(patientId: string, id: string) {
    const item = await prisma.prescription.findFirst({
      where: { id, patientId, ...PATIENT_VISIBLE_PRESCRIPTION },
      select: prescriptionSelect,
    });
    if (!item) throw new AppError("Không tìm thấy đơn thuốc", 404);
    const [described] = await describePrescriptions([item]);
    return { ...described, related: await visitSummaryOf(patientId, item.appointment.id) };
  }

  async listInvoices(patientId: string, input: { page: number; limit: number; status?: InvoiceStatus }) {
    // Lọc "chưa thanh toán" gồm cả hóa đơn đã trả còn hóa đơn bổ sung chưa thu.
    const where: Prisma.InvoiceWhereInput = input.status === "UNPAID"
      ? { patientId, OR: [{ status: "UNPAID" }, { status: "PAID", supplements: { some: { status: "UNPAID" } } }] }
      : { patientId, status: input.status };
    const [items, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        select: invoiceSelect,
        orderBy: { createdAt: "desc" },
        skip: (input.page - 1) * input.limit,
        take: input.limit,
      }),
      prisma.invoice.count({ where }),
    ]);
    return { items: await withRefunds(items.map(withSupplementDue)), meta: paginationMeta(input.page, input.limit, total) };
  }

  async getInvoice(patientId: string, id: string) {
    const item = await prisma.invoice.findFirst({
      where: { id, patientId },
      select: invoiceSelect,
    });
    if (!item) throw new AppError("Không tìm thấy hóa đơn", 404);
    const [invoice] = await withRefunds([withSupplementDue(item)]);
    const owner = await prisma.invoice.findUniqueOrThrow({ where: { id: item.id }, select: { appointmentId: true } });
    const [related, onlinePayment] = await Promise.all([
      visitSummaryOf(patientId, owner.appointmentId),
      item.status === "UNPAID" ? findOngoingOnlinePayment(item.id) : null,
    ]);
    return { ...invoice, onlinePayment, related };
  }

  async getMedicalFileSource(patientId: string, recordId: string, labResultId?: string) {
    const record = await prisma.medicalRecord.findFirst({
      where: { id: recordId, patientId, status: "PUBLISHED" },
      select: labResultId
        ? {
            labResults: {
              where: { id: labResultId },
              select: { fileUrl: true, testName: true },
              take: 1,
            },
          }
        : { resultPdfUrl: true, recordCode: true },
    });
    if (!record) throw new AppError("Không tìm thấy file kết quả", 404);

    if (labResultId && "labResults" in record) {
      const lab = record.labResults[0];
      if (!lab?.fileUrl) throw new AppError("Không tìm thấy file kết quả", 404);
      return { url: lab.fileUrl, fileName: `lab-result-${labResultId}` };
    }
    if ("resultPdfUrl" in record && record.resultPdfUrl) {
      return { url: record.resultPdfUrl, fileName: `${record.recordCode}-result` };
    }
    throw new AppError("Không tìm thấy file kết quả", 404);
  }
}

export default new PatientPortalService();
