import { logClinicalAction } from "./clinicalLog.service.js";
import { loadViewerPermissions, redactMedicalRecord, unfinishedRecordWhere } from "./dataVisibility.js";
import { Prisma } from "../../generated/prisma/client.js";
import type {
  MedicalResultStatus,
} from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../utils/appError.js";
import { parseDateOnly, toDateOnly } from "../utils/time.js";
import { CODE_PREFIX, generateDatedCode } from "../utils/datedCode.js";
import { withoutSignature } from "../utils/privateFileUrl.js";
import MediaAssetService from "./mediaAsset.service.js";
import FollowUpService from "./followUp.service.js";
import PatientEventNotificationService from "./patientEventNotification.service.js";
import { normalizeOptionalString } from "../utils/text.js";
import { generateUniqueCode } from "../utils/uniqueCode.js";
import type { Actor } from "../types/actor.js";
import { logger } from "../observability/logger.js";


type UpdateMedicalRecordInput = {
  symptoms?: string | null;
  diagnosis?: string | null;
  treatment?: string | null;
  doctorNotes?: string | null;
  resultPdfUrl?: string | null;
  followUpDate?: string | null;
  followUpNote?: string | null;
  previous?: Partial<Record<RecordField, string | null>>;
};

const recordFieldLabel = {
  symptoms: "Triệu chứng",
  diagnosis: "Chẩn đoán",
  treatment: "Hướng điều trị",
  doctorNotes: "Ghi chú",
  followUpDate: "Ngày tái khám",
  followUpNote: "Lời dặn tái khám",
  resultPdfUrl: "Tệp kết quả",
};
type RecordField = keyof typeof recordFieldLabel;

type LabResultInput = {
  testName: string;
  resultValue?: string | null;
  unit?: string | null;
  referenceRange?: string | null;
  conclusion?: string | null;
  fileUrl?: string | null;
};

export const medicalRecordSelect = {
  id: true,
  recordCode: true,
  symptoms: true,
  diagnosis: true,
  treatment: true,
  doctorNotes: true,
  followUpDate: true,
  followUpNote: true,
  status: true,
  resultPdfUrl: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  patient: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
    },
  },
  doctor: {
    select: {
      id: true,
      userId: true,
      title: true,
      specialization: true,
      user: {
        select: {
          fullName: true,
          avatar: true,
        },
      },
      department: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  },
  appointment: {
    select: {
      id: true,
      bookingCode: true,
      appointmentDate: true,
      startTime: true,
      endTime: true,
      queueNumber: true,
      // Lịch tái khám: hồ sơ của lần khám đã hẹn.
      followUpRecord: { select: { id: true, recordCode: true, diagnosis: true, appointment: { select: { appointmentDate: true } } } },
      status: true,
      patientName: true,
      patientPhone: true,
      reason: true,
    },
  },
  labResults: {
    orderBy: {
      createdAt: "asc",
    },
  },
  // Một hồ sơ khám có thể có nhiều đơn (đơn chính và các đơn bổ sung), theo thứ tự tạo.
  prescriptions: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      prescriptionCode: true,
      status: true,
      note: true,
      issuedAt: true,
      cancelledAt: true,
      items: {
        orderBy: [
          {
            sortOrder: "asc",
          },
          {
            createdAt: "asc",
          },
        ],
      },
    },
  },
} satisfies Prisma.MedicalRecordSelect;

class MedicalRecordService {
  async ensureForAppointment(
    appointmentId: string,
    tx: Prisma.TransactionClient = prisma,
  ) {
    const appointment = await tx.appointment.findUnique({
      where: { id: appointmentId },
      select: {
        id: true,
        patientId: true,
        doctorId: true,
        medicalRecord: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    if (appointment.medicalRecord) {
      return appointment.medicalRecord;
    }

    return tx.medicalRecord.create({
      data: {
        recordCode: await this.generateUniqueRecordCode(tx),
        appointmentId: appointment.id,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        status: "DRAFT",
      },
      select: {
        id: true,
      },
    });
  }

  async list(
    query: {
      status?: MedicalResultStatus;
      doctorId?: string;
      patientId?: string;
      recordCode?: string;
      /** Tìm gần đúng theo mã hồ sơ, mã lịch hoặc tên người khám. */
      q?: string;
      date?: string;
      /** Mã một hồ sơ: chỉ trả các lần khám trước đó của đúng người khám trong hồ sơ ấy. */
      previousOf?: string;
      /** Chỉ các ca đã khám xong mà bác sĩ còn việc phải làm (thiếu kết luận hoặc còn đơn nháp). */
      unfinished?: boolean;
      page?: number;
      limit?: number;
    },
    actor: Actor,
  ) {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;
    const searchTerm = query.q?.trim() || undefined;

    const conditions: Prisma.MedicalRecordWhereInput[] = [];
    if (searchTerm) {
      conditions.push({
        OR: [
          { recordCode: { contains: searchTerm, mode: "insensitive" as const } },
          { appointment: { is: { bookingCode: { contains: searchTerm, mode: "insensitive" as const } } } },
          { patient: { is: { fullName: { contains: searchTerm, mode: "insensitive" as const } } } },
        ],
      });
    }
    if (query.unfinished) conditions.push(unfinishedRecordWhere);
    if (query.previousOf) conditions.push(await this.previousVisitsOf(query.previousOf, actor));

    const where: Prisma.MedicalRecordWhereInput = {
      AND: conditions.length ? conditions : undefined,
      status: query.status,
      doctorId: query.doctorId,
      patientId: query.patientId,
      recordCode: query.recordCode,
      appointment: query.date
        ? {
            appointmentDate: parseDateOnly(query.date),
          }
        : undefined,
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const [items, total] = await prisma.$transaction([
      prisma.medicalRecord.findMany({
        where,
        select: medicalRecordSelect,
        orderBy: query.previousOf
          ? [{ appointment: { appointmentDate: "desc" } }, { appointment: { startTime: "desc" } }]
          : { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.medicalRecord.count({ where }),
    ]);

    // Đơn thuốc nhúng trong hồ sơ chỉ hiện với người có quyền xem đơn thuốc (xem dataVisibility).
    const viewer = await loadViewerPermissions(actor.role);

    return {
      items: items.map((item) => redactMedicalRecord(item, viewer)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /** Hồ sơ còn dở cho màn làm việc của bác sĩ: vài hồ sơ mới nhất với đúng phần màn hình cần, và các con số. */
  async unfinishedSummary(actor: Actor, take: number) {
    const unfinished = this.withActorScope(unfinishedRecordWhere, actor);
    const [records, total, drafts] = await prisma.$transaction([
      prisma.medicalRecord.findMany({
        where: unfinished,
        select: {
          id: true,
          diagnosis: true,
          treatment: true,
          appointment: { select: { bookingCode: true, appointmentDate: true, patientName: true } },
          prescriptions: { select: { status: true } },
        },
        orderBy: { createdAt: "desc" },
        take,
      }),
      prisma.medicalRecord.count({ where: unfinished }),
      prisma.medicalRecord.count({ where: this.withActorScope({ status: "DRAFT" }, actor) }),
    ]);
    const viewer = await loadViewerPermissions(actor.role);
    const items = records.map((record) => ({ id: record.id, appointment: record.appointment, gaps: redactMedicalRecord(record, viewer).gaps }));
    return { items, total, drafts };
  }

  async getById(id: string, actor: Actor) {
    const record = await prisma.medicalRecord.findFirst({
      where: this.withActorScope({ id }, actor),
      select: medicalRecordSelect,
    });

    if (!record) {
      throw new AppError("Không tìm thấy hồ sơ khám", 404);
    }

    return redactMedicalRecord(record, await loadViewerPermissions(actor.role));
  }

  // Nguồn tệp kết quả để bác sĩ mở trong dashboard: cùng phạm vi truy cập với getById, nên bác sĩ
  // chỉ mở được tệp của hồ sơ mình được xem. Máy chủ ký lại đường dẫn riêng tư khi tải.
  async getFileSource(id: string, actor: Actor, labResultId?: string) {
    const record = await prisma.medicalRecord.findFirst({
      where: this.withActorScope({ id }, actor),
      select: {
        id: true,
        recordCode: true,
        resultPdfUrl: true,
        labResults: labResultId
          ? { where: { id: labResultId }, select: { fileUrl: true }, take: 1 }
          : false,
      },
    });
    if (!record) throw new AppError("Không tìm thấy hồ sơ khám", 404);

    if (labResultId) {
      const url = record.labResults?.[0]?.fileUrl;
      if (!url) throw new AppError("Không tìm thấy file kết quả", 404);
      return { recordId: record.id, url, fileName: `${record.recordCode}-lab-${labResultId}` };
    }
    if (!record.resultPdfUrl) throw new AppError("Không tìm thấy file kết quả", 404);
    return { recordId: record.id, url: record.resultPdfUrl, fileName: `${record.recordCode}-result` };
  }

  async update(id: string, input: UpdateMedicalRecordInput, actor: Actor) {
    const current = await this.getById(id, actor);
    const followUpDate = FollowUpService.parseDate(input.followUpDate, current.appointment.appointmentDate);

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "MedicalRecord" WHERE "id" = ${id} FOR UPDATE`);
      const stored = await tx.medicalRecord.findUniqueOrThrow({
        where: { id },
        select: { symptoms: true, diagnosis: true, treatment: true, doctorNotes: true, followUpDate: true, followUpNote: true, resultPdfUrl: true },
      });
      this.assertFieldsUnchanged({ ...stored, followUpDate: stored.followUpDate && toDateOnly(stored.followUpDate) }, input);
      const updated = await tx.medicalRecord.update({
        where: { id },
        data: {
          symptoms: normalizeOptionalString(input.symptoms),
          diagnosis: normalizeOptionalString(input.diagnosis),
          treatment: normalizeOptionalString(input.treatment),
          doctorNotes: normalizeOptionalString(input.doctorNotes),
          resultPdfUrl: normalizeOptionalString(input.resultPdfUrl),
          followUpDate,
          // Bỏ ngày hẹn thì lời dặn cũng bỏ theo.
          followUpNote: followUpDate === null ? null : normalizeOptionalString(input.followUpNote),
        },
        select: medicalRecordSelect,
      });
      await logClinicalAction(tx, {
        action: "MEDICAL_RESULT_UPDATED",
        actorId: actor.userId,
        medicalRecordId: id,
        note: "Cập nhật hồ sơ khám",
      });
      if (followUpDate !== undefined) await FollowUpService.syncReminder(tx, id);
      if (input.resultPdfUrl !== undefined) {
        await MediaAssetService.syncMedicalFile({ ownerId: id, url: updated.resultPdfUrl, previousUrl: stored.resultPdfUrl }, tx);
      }
      return updated;
    });

    // Bác sĩ ghi kết luận sau khi hóa đơn đã thu: hồ sơ đủ điều kiện nên mở cho người khám ngay.
    if (input.diagnosis !== undefined || input.treatment !== undefined) {
      await this.publishWhenReady(current.appointment.id).catch((error) => {
        logger.error("[AUTO_PUBLISH] cannot publish after record update:", error);
      });
    }
    return result;
  }

  /** Ô người dùng gửi mà nơi khác vừa đổi thì không ghi đè. Bản lưu đã đúng bằng nội dung gửi lên thì coi như xong (gửi lại). */
  private assertFieldsUnchanged(stored: Record<RecordField, string | null>, input: UpdateMedicalRecordInput) {
    const changed = (Object.keys(recordFieldLabel) as RecordField[]).filter((field) => {
      if (input[field] === undefined || input.previous?.[field] === undefined) return false;
      // Bản ghi cũ còn lưu đường dẫn tệp có chữ ký, màn hình thì chỉ nhận bản không có: so phần không có chữ ký.
      const text = (value: string | null | undefined) => normalizeOptionalString(value && withoutSignature(value));
      const now = text(stored[field]);
      return now !== text(input.previous[field]) && now !== text(input[field]);
    });
    if (changed.length > 0) {
      throw new AppError(
        `${changed.map((field) => recordFieldLabel[field]).join(", ")} vừa được sửa ở nơi khác nên chưa lưu. Hãy tải lại hồ sơ để xem nội dung mới.`,
        409,
        "RECORD_FIELD_CHANGED",
      );
    }
  }

  /**
   * Tự công bố hồ sơ khi đủ ba điều kiện: lịch đã hoàn thành, hóa đơn đã thanh toán, hồ sơ có chẩn đoán hoặc hướng
   * điều trị. Gọi sau khi hóa đơn được thu và sau khi bác sĩ cập nhật hồ sơ; chưa đủ điều kiện thì không làm gì.
   * Bác sĩ vẫn có thể công bố sớm bằng tay (`publish`).
   */
  async publishWhenReady(appointmentId: string) {
    const record = await prisma.medicalRecord.findFirst({
      where: {
        appointmentId,
        status: "DRAFT",
        appointment: { status: "COMPLETED", invoice: { status: "PAID" } },
        OR: [{ diagnosis: { not: null } }, { treatment: { not: null } }],
      },
      select: { id: true, recordCode: true, patientId: true, appointment: { select: { bookingCode: true } } },
    });
    if (!record) return false;
    return this.markPublished(
      { id: record.id, recordCode: record.recordCode, patientId: record.patientId, bookingCode: record.appointment.bookingCode },
      { onlyIfDraft: true },
    );
  }

  async publish(id: string, actor: Actor) {
    const record = await this.getById(id, actor);

    if (!["IN_PROGRESS", "COMPLETED"].includes(record.appointment.status)) {
      throw new AppError(
        "Chỉ có thể phát hành kết quả sau khi bắt đầu khám",
        400,
      );
    }

    await this.markPublished(
      { id, recordCode: record.recordCode, patientId: record.patient.id, bookingCode: record.appointment.bookingCode },
      { actorId: actor.userId },
    );
    return prisma.medicalRecord.findUniqueOrThrow({ where: { id }, select: medicalRecordSelect });
  }

  /** Đánh dấu đã công bố, ghi nhật ký và báo người khám trong cùng một giao dịch. `onlyIfDraft` chống công bố hai lần. */
  private async markPublished(
    record: { id: string; recordCode: string; patientId: string; bookingCode: string },
    options: { actorId?: string; onlyIfDraft?: boolean } = {},
  ) {
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.medicalRecord.updateMany({
        where: { id: record.id, ...(options.onlyIfDraft ? { status: "DRAFT" as const } : {}) },
        data: { status: "PUBLISHED", publishedAt: new Date() },
      });
      if (claimed.count !== 1) return false;
      await logClinicalAction(tx, {
        action: "MEDICAL_RESULT_PUBLISHED",
        actorId: options.actorId,
        medicalRecordId: record.id,
        note: options.actorId ? "Công bố kết quả khám cho người khám" : "Tự công bố kết quả khám sau khi thanh toán",
      });
      await PatientEventNotificationService.createMedicalResultPublished(
        { userId: record.patientId, recordId: record.id, recordCode: record.recordCode, bookingCode: record.bookingCode },
        tx,
      );
      await FollowUpService.syncReminder(tx, record.id);
      return true;
    });
  }

  async archive(id: string, actor: Actor) {
    await this.getById(id, actor);

    return prisma.$transaction(async (tx) => {
      const archived = await tx.medicalRecord.update({
        where: { id },
        data: {
          status: "ARCHIVED",
        },
        select: medicalRecordSelect,
      });
      await logClinicalAction(tx, {
        action: "MEDICAL_RESULT_UPDATED",
        actorId: actor.userId,
        medicalRecordId: id,
        note: "Lưu trữ hồ sơ khám",
      });
      await FollowUpService.syncReminder(tx, id);
      return archived;
    });
  }

  async createLabResult(recordId: string, input: LabResultInput, actor: Actor) {
    await this.getById(recordId, actor);

    return prisma.$transaction(async (tx) => {
      const created = await tx.labResult.create({
        data: {
          medicalRecordId: recordId,
          testName: input.testName,
          resultValue: normalizeOptionalString(input.resultValue),
          unit: normalizeOptionalString(input.unit),
          referenceRange: normalizeOptionalString(input.referenceRange),
          conclusion: normalizeOptionalString(input.conclusion),
          fileUrl: normalizeOptionalString(input.fileUrl),
        },
      });
      await logClinicalAction(tx, {
        action: "LAB_RESULT_CHANGED",
        actorId: actor.userId,
        medicalRecordId: recordId,
        note: "Thêm kết quả cận lâm sàng",
      });
      await MediaAssetService.syncMedicalFile({ ownerId: created.id, url: created.fileUrl }, tx);
      return created;
    });
  }

  async updateLabResult(
    recordId: string,
    labResultId: string,
    input: Partial<LabResultInput>,
    actor: Actor,
  ) {
    await this.getById(recordId, actor);
    const previous = await this.getLabResult(recordId, labResultId);

    return prisma.$transaction(async (tx) => {
      const updated = await tx.labResult.update({
        where: { id: labResultId },
        data: {
          testName: input.testName,
          resultValue: normalizeOptionalString(input.resultValue),
          unit: normalizeOptionalString(input.unit),
          referenceRange: normalizeOptionalString(input.referenceRange),
          conclusion: normalizeOptionalString(input.conclusion),
          fileUrl: normalizeOptionalString(input.fileUrl),
        },
      });
      await logClinicalAction(tx, {
        action: "LAB_RESULT_CHANGED",
        actorId: actor.userId,
        medicalRecordId: recordId,
        note: "Sửa kết quả cận lâm sàng",
      });
      if (input.fileUrl !== undefined) {
        await MediaAssetService.syncMedicalFile({ ownerId: labResultId, url: updated.fileUrl, previousUrl: previous.fileUrl }, tx);
      }
      return updated;
    });
  }

  async deleteLabResult(recordId: string, labResultId: string, actor: Actor) {
    await this.getById(recordId, actor);
    const labResult = await this.getLabResult(recordId, labResultId);

    await prisma.$transaction(async (tx) => {
      await tx.labResult.delete({
        where: { id: labResultId },
      });
      await logClinicalAction(tx, {
        action: "LAB_RESULT_CHANGED",
        actorId: actor.userId,
        medicalRecordId: recordId,
        note: "Xóa kết quả cận lâm sàng",
      });
      await MediaAssetService.syncMedicalFile({ ownerId: labResultId, url: null, previousUrl: labResult.fileUrl }, tx);
    });
    return labResult;
  }

  /**
   * Điều kiện "các lần khám trước" của đúng người khám trong một hồ sơ. Người thân dùng chung tài khoản với chủ tài khoản nên lọc
   * theo tài khoản sẽ trộn hồ sơ của nhiều người: người thân khớp theo mã hồ sơ người thân; đặt cho bản thân (hoặc lịch không gắn
   * hồ sơ người thân) phải khớp cả họ tên chụp lại lúc đặt. Thà thiếu một lần khám còn hơn hiện nhầm của người khác.
   */
  private async previousVisitsOf(recordId: string, actor: Actor): Promise<Prisma.MedicalRecordWhereInput> {
    const current = await prisma.medicalRecord.findFirst({
      where: this.withActorScope({ id: recordId }, actor),
      select: {
        id: true,
        patientId: true,
        appointment: { select: { appointmentDate: true, startTime: true, patientName: true, dependentProfileId: true } },
      },
    });
    if (!current) throw new AppError("Không tìm thấy hồ sơ khám", 404);
    const { appointmentDate, startTime, patientName, dependentProfileId } = current.appointment;
    return {
      id: { not: current.id },
      patientId: current.patientId,
      appointment: {
        is: {
          ...(dependentProfileId
            ? { dependentProfileId }
            : { dependentProfileId: null, patientName: { equals: patientName, mode: "insensitive" } }),
          OR: [{ appointmentDate: { lt: appointmentDate } }, { appointmentDate, startTime: { lt: startTime } }],
        },
      },
    };
  }

  private withActorScope(where: Prisma.MedicalRecordWhereInput, actor: Actor) {
    if (actor.role === "DOCTOR") {
      return {
        ...where,
        doctor: {
          userId: actor.userId,
        },
      };
    }

    return where;
  }

  private async getLabResult(recordId: string, labResultId: string) {
    const labResult = await prisma.labResult.findFirst({
      where: {
        id: labResultId,
        medicalRecordId: recordId,
      },
    });

    if (!labResult) {
      throw new AppError("Không tìm thấy kết quả cận lâm sàng", 404);
    }

    return labResult;
  }

  private generateUniqueRecordCode(tx: Prisma.TransactionClient) {
    return generateUniqueCode(
      () => generateDatedCode(CODE_PREFIX.medicalRecord),
      async (recordCode) => Boolean(await tx.medicalRecord.findUnique({ where: { recordCode }, select: { id: true } })),
      "Không thể tạo mã hồ sơ khám",
    );
  }
}

export default new MedicalRecordService();
