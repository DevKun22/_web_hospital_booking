import { logClinicalAction } from "./clinicalLog.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { PrescriptionStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../config/prisma.js";
import InvoiceMedicineService from "./invoiceMedicine.service.js";
import OutboxEventService from "./outboxEvent.service.js";
import { AppError } from "../utils/appError.js";
import { runInBackground } from "../utils/backgroundWork.js";
import { CODE_PREFIX, generateDatedCode } from "../utils/datedCode.js";
import MedicineAvailabilityService from "./medicineAvailability.service.js";
import PatientEventNotificationService from "./patientEventNotification.service.js";
import StaffNotificationService from "./staffNotification.service.js";
import { loadViewerPermissions, redactPrescription } from "./dataVisibility.js";
import { normalizeOptionalString } from "../utils/text.js";
import { generateUniqueCode } from "../utils/uniqueCode.js";
import type { Actor } from "../types/actor.js";
import { logger } from "../observability/logger.js";


type PrescriptionItemInput = {
  // Gắn thuốc trong danh mục kho (null/bỏ trống = thuốc ngoài danh mục, người khám tự mua).
  medicineId?: string | null;
  // Thuốc người khám tự mua ngoài: không trừ kho, không tính tiền. Dòng không gắn thuốc kho luôn là mua ngoài.
  buyOutside?: boolean;
  medicineName: string;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  quantity?: number | null;
  unit?: string | null;
  instruction?: string | null;
  sortOrder?: number;
};

type CreatePrescriptionInput = {
  note?: string | null;
  items?: PrescriptionItemInput[];
};

type UpdatePrescriptionInput = {
  note?: string | null;
};

export const prescriptionSelect = {
  id: true,
  prescriptionCode: true,
  status: true,
  note: true,
  issuedAt: true,
  dispenseStatus: true,
  cancelledAt: true,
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
      status: true,
      patientName: true,
      patientPhone: true,
    },
  },
  medicalRecord: {
    select: {
      id: true,
      recordCode: true,
      status: true,
      diagnosis: true,
      treatment: true,
    },
  },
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
} satisfies Prisma.PrescriptionSelect;

const OUTSIDE_NOTE = "Thuốc mua ngoài: người khám tự mua, không trừ kho và không tính tiền";

// Trạng thái xử lý của một dòng khi soạn đơn: dòng mua ngoài đi thẳng vào OUTSIDE (ràng buộc ở cơ sở dữ liệu: dòng không có
// medicineId bắt buộc là OUTSIDE), dòng lấy từ kho chờ dược sĩ cấp.
const itemFulfillment = (medicineId: string | null | undefined, buyOutside: boolean | undefined) =>
  !medicineId || buyOutside
    ? ({ fulfillmentStatus: "OUTSIDE", fulfillmentNote: OUTSIDE_NOTE } as const)
    : ({ fulfillmentStatus: "PENDING", fulfillmentNote: null } as const);

class PrescriptionService {
  async list(
    query: {
      status?: PrescriptionStatus;
      doctorId?: string;
      patientId?: string;
      medicalRecordId?: string;
      appointmentId?: string;
      prescriptionCode?: string;
      /** Tìm gần đúng theo mã đơn, mã hồ sơ hoặc tên người khám. */
      q?: string;
      page?: number;
      limit?: number;
    },
    actor: Actor,
  ) {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;
    const searchTerm = query.q?.trim() || undefined;

    const where: Prisma.PrescriptionWhereInput = {
      AND: searchTerm
        ? [
            {
              OR: [
                { prescriptionCode: { contains: searchTerm, mode: "insensitive" as const } },
                { medicalRecord: { is: { recordCode: { contains: searchTerm, mode: "insensitive" as const } } } },
                { patient: { is: { fullName: { contains: searchTerm, mode: "insensitive" as const } } } },
              ],
            },
          ]
        : undefined,
      status: query.status,
      doctorId: query.doctorId,
      patientId: query.patientId,
      medicalRecordId: query.medicalRecordId,
      appointmentId: query.appointmentId,
      prescriptionCode: query.prescriptionCode,
    };

    const scopedWhere = this.withActorScope(where, actor);

    const [items, total] = await prisma.$transaction([
      prisma.prescription.findMany({
        where: scopedWhere,
        select: prescriptionSelect,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),
      prisma.prescription.count({ where: scopedWhere }),
    ]);

    // Chẩn đoán và hướng điều trị của hồ sơ chỉ hiện với người có quyền xem bệnh án (dược sĩ chỉ cần đơn thuốc).
    const viewer = await loadViewerPermissions(actor.role);

    return {
      items: items.map((item) => redactPrescription(item, viewer)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getById(id: string, actor: Actor) {
    const prescription = await prisma.prescription.findFirst({
      where: this.withActorScope({ id }, actor),
      select: prescriptionSelect,
    });

    if (!prescription) {
      throw new AppError("Không tìm thấy đơn thuốc", 404);
    }

    return redactPrescription(
      await this.withAvailability(prescription),
      await loadViewerPermissions(actor.role),
    );
  }

  // Mỗi dòng đã gắn thuốc kho kèm mức khả dụng (còn/sắp hết/hết) và cờ vượt tồn, để bác sĩ biết sớm.
  // Chỉ là thông tin tham khảo tại thời điểm đọc; việc trừ kho chính thức vẫn ở bước dược sĩ cấp.
  private async withAvailability<T extends { items: { id: string; medicineId: string | null; quantity: number | null }[] }>(
    prescription: T,
  ) {
    const availability = await MedicineAvailabilityService.forItems(prescription.items);
    return {
      ...prescription,
      items: prescription.items.map((item) => ({ ...item, availability: availability.get(item.id) ?? null })),
    };
  }

  // Chỉ gắn thuốc còn trong danh mục và đang dùng; để trống thì dòng là thuốc ngoài danh mục.
  private async resolveMedicineId(medicineId: string | null | undefined) {
    if (!medicineId) return medicineId;
    if (!(await MedicineAvailabilityService.assertUsable(medicineId))) {
      throw new AppError("Thuốc không có trong danh mục hoặc đã ngừng sử dụng", 400, "MEDICINE_NOT_USABLE");
    }
    return medicineId;
  }

  // Số lượng cấp được trừ kho và tính tiền theo đơn vị của danh mục, nên thuốc kho luôn lấy đơn vị đó dù client gửi gì.
  // Đơn vị của liều dùng nằm trong chuỗi liều ("10 ml") và giữ nguyên. Thuốc ngoài danh mục thì theo chữ bác sĩ gõ.
  private async supplyUnit(client: Prisma.TransactionClient, medicineId: string | null | undefined, typed: string | null | undefined) {
    if (!medicineId) return normalizeOptionalString(typed);
    const medicine = await client.medicine.findUniqueOrThrow({ where: { id: medicineId }, select: { unit: true } });
    return medicine.unit;
  }

  async createForMedicalRecord(
    recordIdOrCode: string,
    input: CreatePrescriptionInput,
    actor: Actor,
  ) {
    const record = await this.getRecordForWrite(recordIdOrCode, actor);

    // Một hồ sơ khám có thể có nhiều đơn: đơn đã phát hành là bất biến, thêm thuốc sau đó là một đơn bổ sung mới.
    // Mỗi hồ sơ chỉ được có một đơn nháp cùng lúc (cơ sở dữ liệu cũng chặn bằng chỉ mục duy nhất có điều kiện).
    if (record.prescriptions.some((existing) => existing.status === "DRAFT")) {
      throw new AppError(
        "Hồ sơ khám đang có một đơn nháp. Hãy phát hành hoặc xóa đơn nháp đó trước khi tạo đơn bổ sung",
        409,
        "PRESCRIPTION_DRAFT_EXISTS",
      );
    }

    const itemInputs = input.items || [];
    const medicineIds: (string | null | undefined)[] = [];
    for (const item of itemInputs) medicineIds.push(await this.resolveMedicineId(item.medicineId));

    try {
      return await prisma.$transaction(async (tx) => {
        const units: (string | null | undefined)[] = [];
        for (const [index, item] of itemInputs.entries()) units.push(await this.supplyUnit(tx, medicineIds[index], item.unit));
        const prescription = await tx.prescription.create({
          data: {
            prescriptionCode: await this.generateUniquePrescriptionCode(tx),
            medicalRecordId: record.id,
            appointmentId: record.appointmentId,
            patientId: record.patientId,
            doctorId: record.doctorId,
            note: normalizeOptionalString(input.note),
            items: {
              create: itemInputs.map((item, index) => ({
                medicineId: medicineIds[index] ?? null,
                medicineName: item.medicineName,
                dosage: normalizeOptionalString(item.dosage),
                frequency: normalizeOptionalString(item.frequency),
                duration: normalizeOptionalString(item.duration),
                quantity: item.quantity,
                unit: units[index],
                instruction: normalizeOptionalString(item.instruction),
                sortOrder: item.sortOrder ?? index,
                ...itemFulfillment(medicineIds[index], item.buyOutside),
              })),
            },
          },
          select: {
            id: true,
          },
        });

        return tx.prescription.findUniqueOrThrow({
          where: {
            id: prescription.id,
          },
          select: prescriptionSelect,
        });
      });
    } catch (error) {
      // Hai yêu cầu tạo đơn nháp cùng lúc: chỉ một yêu cầu thắng ở chỉ mục duy nhất có điều kiện.
      if ((error as { code?: string }).code === "P2002") {
        throw new AppError("Hồ sơ khám đang có một đơn nháp", 409, "PRESCRIPTION_DRAFT_EXISTS");
      }
      throw error;
    }
  }

  async update(id: string, input: UpdatePrescriptionInput, actor: Actor) {
    await this.ensureDraft(id, actor);

    return prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      return tx.prescription.update({ where: { id }, data: { note: normalizeOptionalString(input.note) }, select: prescriptionSelect });
    });
  }

  async issue(id: string, actor: Actor, options: { acknowledgeShortage?: boolean } = {}) {
    const prescription = await this.ensureDraft(id, actor);

    if (prescription.items.length === 0) {
      throw new AppError(
        "Đơn thuốc cần có ít nhất 1 thuốc trước khi phát hành",
        400,
      );
    }

    // Dòng gắn thuốc kho mà số lượng kê vượt khả năng cấp: không tính tiền và không chờ cấp, vì cơ sở không có thuốc
    // để cấp. Bác sĩ phải xác nhận rõ; sau đó các dòng này được đánh dấu "kho hết hàng, người khám tự mua".
    // Dòng bác sĩ đã đánh dấu mua ngoài không lấy từ kho nên không tính vào nhu cầu kho.
    const stockItems = prescription.items.filter((item) => item.fulfillmentStatus === "PENDING");
    // Dòng lấy từ kho phải có số lượng: nếu thiếu thì dược sĩ không trừ kho được, nên chặn ngay từ lúc phát hành.
    const missingQuantity = stockItems.filter((item) => item.medicineId && (!item.quantity || item.quantity <= 0));
    if (missingQuantity.length > 0) {
      throw new AppError(
        `Cần nhập số lượng cho ${missingQuantity.map((item) => item.medicineName).join(", ")} trước khi phát hành, hoặc đánh dấu người khám tự mua.`,
        400,
        "ITEM_QUANTITY_REQUIRED",
      );
    }
    const availability = await MedicineAvailabilityService.forItems(stockItems);
    const shortItems = stockItems.filter((item) => availability.get(item.id)?.short);
    if (shortItems.length > 0 && !options.acknowledgeShortage) {
      throw new AppError(
        `Kho không đủ thuốc cho ${shortItems.length} dòng (${shortItems.map((item) => item.medicineName).join(", ")}). Giảm số lượng, đổi thuốc, hoặc xác nhận để người khám tự mua phần này.`,
        409,
        "STOCK_SHORT_ACK_REQUIRED",
      );
    }

    const transition = await prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, id);
      // Số lượng và tồn kho ở trên được xét theo các dòng đã đọc: dòng nào vừa đổi thì bác sĩ phải xem lại rồi mới phát hành.
      const lines = await tx.prescriptionItem.findMany({ where: { prescriptionId: id }, select: { id: true, medicineId: true, quantity: true, fulfillmentStatus: true } });
      const lineKey = (item: (typeof lines)[number]) => [item.id, item.medicineId, item.quantity, item.fulfillmentStatus].join("|");
      const checked = new Set(prescription.items.map(lineKey));
      if (lines.length !== checked.size || lines.some((item) => !checked.has(lineKey(item)))) {
        throw new AppError("Đơn thuốc vừa được sửa ở nơi khác. Hãy xem lại đơn rồi phát hành.", 409, "PRESCRIPTION_STATE_CONFLICT");
      }
      await tx.prescription.update({ where: { id }, data: { status: "ISSUED", issuedAt: new Date(), cancelledAt: null }, select: { id: true } });
      if (shortItems.length > 0) {
        await tx.prescriptionItem.updateMany({
          where: { id: { in: shortItems.map((item) => item.id) } },
          data: { fulfillmentStatus: "OUT_OF_STOCK", fulfillmentNote: "Kho không đủ lúc kê đơn" },
        });
      }
      const updatedPrescription = await tx.prescription.findUniqueOrThrow({ where: { id }, select: prescriptionSelect });
      await logClinicalAction(tx, {
        action: "PRESCRIPTION_ISSUED",
        actorId: actor.userId,
        prescriptionId: id,
        note: "Phát hành đơn thuốc",
      });
      const notification =
        await PatientEventNotificationService.createPrescriptionIssued(
          {
            userId: prescription.patient.id,
            prescriptionId: prescription.id,
            prescriptionCode: prescription.prescriptionCode,
            bookingCode: prescription.appointment.bookingCode,
          },
          tx,
        );

      const medicineSync = await OutboxEventService.enqueueMedicineSync({
        target: "PRESCRIPTION", targetId: id, actor,
        dedupeKey: `prescription:${id}:issued:medicine-sync`,
      }, tx);
      return { updatedPrescription, notificationId: notification.id, medicineSyncId: medicineSync.id };
    });

    // Tiền thuốc vào hóa đơn: sự kiện đã nằm trong hàng đợi nên bác sĩ không phải đợi.
    runInBackground("medicine sync after issue", () => OutboxEventService.dispatchById(transition.medicineSyncId));
    return transition.updatedPrescription;
  }

  async cancel(id: string, actor: Actor, reason?: string) {
    const prescription = await this.getById(id, actor);

    if (prescription.status === "CANCELLED") {
      throw new AppError("Đơn thuốc đã bị hủy", 400);
    }

    // Thuốc đã xuất kho thì không hủy đơn được nữa, tránh lệch giữa đơn và sổ kho.
    const dispensed = await prisma.prescription.findUnique({
      where: { id },
      select: { dispenseStatus: true },
    });
    if (dispensed?.dispenseStatus === "DISPENSED") {
      throw new AppError("Đơn thuốc đã được cấp phát, không thể hủy", 409, "PRESCRIPTION_DISPENSED");
    }

    // Đơn đã thu tiền vẫn huỷ được ngay (phải dừng được thuốc kê sai), nhưng phải ghi lý do; tiền chuyển sang chờ hoàn.
    const billing = await InvoiceMedicineService.prescriptionBilling(id);
    const cancelReason = reason?.trim();
    if (billing.collected > 0 && !cancelReason) {
      throw new AppError("Đơn đã thu tiền thuốc, cần ghi lý do huỷ", 400, "CANCEL_REASON_REQUIRED");
    }

    const cancelled = await prisma.$transaction(async (tx) => {
      const claimed = await tx.prescription.updateMany({
        where: { id, status: { not: "CANCELLED" }, dispenseStatus: "NOT_DISPENSED" },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new AppError("Đơn thuốc đã được xử lý, vui lòng tải lại.", 409, "PRESCRIPTION_STATE_CONFLICT");
      }
      const cancelled = await tx.prescription.findUniqueOrThrow({ where: { id }, select: prescriptionSelect });
      await logClinicalAction(tx, {
        action: "PRESCRIPTION_CANCELLED",
        actorId: actor.userId,
        prescriptionId: id,
        note: cancelReason ? `Hủy đơn thuốc: ${cancelReason}` : "Hủy đơn thuốc",
      });
      const medicineSync = await OutboxEventService.enqueueMedicineSync({
        target: "PRESCRIPTION", targetId: id, actor,
        dedupeKey: `prescription:${id}:cancelled:medicine-sync`,
      }, tx);
      return { prescription: cancelled, medicineSyncId: medicineSync.id };
    });
    runInBackground("medicine sync after cancel", async () => {
      await OutboxEventService.dispatchById(cancelled.medicineSyncId);
      await this.notifyRefundPending(id);
    });
    return cancelled.prescription;
  }

  /**
   * Bác sĩ xử lý dòng thuốc của đơn ĐÃ phát hành mà kho không cấp được (hết hàng sau lúc kê, hoặc người khám tự mua):
   * đánh dấu dòng, rồi tiền thuốc được gỡ khỏi hóa đơn (hóa đơn đã thu thì chuyển sang luồng hoàn tiền thuốc). Dược sĩ
   * không có quyền này; chỉ dòng còn chờ cấp của đơn chưa cấp mới đánh dấu được.
   */
  async resolveItem(
    prescriptionId: string,
    itemId: string,
    input: { status: "OUTSIDE" | "OUT_OF_STOCK"; note?: string | null },
    actor: Actor,
  ) {
    const prescription = await this.getById(prescriptionId, actor);
    if (prescription.status !== "ISSUED") {
      throw new AppError("Chỉ xử lý dòng thuốc của đơn đã phát hành", 409, "PRESCRIPTION_NOT_ISSUED");
    }
    const state = await prisma.prescription.findUniqueOrThrow({ where: { id: prescriptionId }, select: { dispenseStatus: true } });
    if (state.dispenseStatus === "DISPENSED") {
      throw new AppError("Đơn thuốc đã được cấp phát, không thể đổi", 409, "PRESCRIPTION_DISPENSED");
    }
    const item = await this.getItem(prescriptionId, itemId);
    if (item.fulfillmentStatus !== "PENDING") {
      throw new AppError("Dòng thuốc này đã được xử lý", 409, "ITEM_ALREADY_RESOLVED");
    }
    const note =
      normalizeOptionalString(input.note) ??
      (input.status === "OUTSIDE" ? "Bác sĩ chuyển sang người khám tự mua" : "Kho hết thuốc sau khi kê đơn");
    const medicineSync = await prisma.$transaction(async (tx) => {
      // Khóa đơn trước dòng thuốc, cùng thứ tự với thao tác cấp thuốc.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Prescription" WHERE "id" = ${prescriptionId} FOR UPDATE`);
      const current = await tx.prescription.findUniqueOrThrow({
        where: { id: prescriptionId },
        select: { status: true, dispenseStatus: true },
      });
      if (current.status !== "ISSUED" || current.dispenseStatus === "DISPENSED") {
        throw new AppError("Đơn thuốc đã được xử lý, vui lòng tải lại.", 409, "PRESCRIPTION_STATE_CONFLICT");
      }
      const claimed = await tx.prescriptionItem.updateMany({
        where: { id: itemId, prescriptionId, fulfillmentStatus: "PENDING" },
        data: { fulfillmentStatus: input.status, fulfillmentNote: note },
      });
      if (claimed.count !== 1) throw new AppError("Dòng thuốc này đã được xử lý", 409, "ITEM_ALREADY_RESOLVED");
      await logClinicalAction(tx, {
        action: "PRESCRIPTION_ISSUED",
        actorId: actor.userId,
        prescriptionId,
        note: "Bác sĩ đánh dấu một dòng thuốc không cấp từ kho",
      });
      return OutboxEventService.enqueueMedicineSync({
        target: "PRESCRIPTION", targetId: prescriptionId, actor,
        dedupeKey: `prescription-item:${itemId}:resolved:medicine-sync`,
      }, tx);
    });
    await OutboxEventService.dispatchById(medicineSync.id).catch((error) => {
      logger.error("[INVOICE_MEDICINE] cannot sync after resolving item:", error);
    });
    runInBackground("refund notice", () => this.notifyRefundPending(prescriptionId));
    return this.getById(prescriptionId, actor);
  }

  /**
   * Người khám không lấy thuốc ở hóa đơn bổ sung chưa thu: các dòng đó chuyển sang tự mua, khoản phải trả được gỡ.
   * Đơn thuốc giữ nguyên để người khám vẫn xem và mua ngoài.
   */
  async declineSupplement(patientId: string, invoiceId: string, supplementId: string) {
    const supplement = await prisma.invoiceSupplement.findFirst({
      where: { id: supplementId, invoiceId, invoice: { patientId } },
      select: { status: true, supplementCode: true, items: { select: { prescriptionItemId: true } } },
    });
    if (!supplement) throw new AppError("Không tìm thấy khoản tiền thuốc bổ sung", 404);
    if (supplement.status !== "UNPAID") {
      throw new AppError("Khoản này đã được xử lý, vui lòng tải lại.", 409, "SUPPLEMENT_STATE_CONFLICT");
    }
    const itemIds = supplement.items.map((item) => item.prescriptionItemId);
    const rows = await prisma.prescriptionItem.findMany({
      where: { id: { in: itemIds } },
      select: { prescriptionId: true, prescription: { select: { prescriptionCode: true, doctor: { select: { userId: true } } } } },
    });
    const prescriptions = new Map(rows.map((row) => [row.prescriptionId, row.prescription]));
    const actor: Actor = { userId: patientId, role: "PATIENT" };
    const syncs = await prisma.$transaction(async (tx) => {
      const events = [];
      for (const prescriptionId of prescriptions.keys()) {
        // Khóa đơn trước dòng thuốc, cùng thứ tự với thao tác cấp thuốc.
        await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Prescription" WHERE "id" = ${prescriptionId} FOR UPDATE`);
        const current = await tx.prescription.findUniqueOrThrow({ where: { id: prescriptionId }, select: { dispenseStatus: true } });
        if (current.dispenseStatus === "DISPENSED") {
          throw new AppError("Thuốc đã được cấp, không thể bỏ khoản này.", 409, "PRESCRIPTION_DISPENSED");
        }
        await tx.prescriptionItem.updateMany({
          where: { id: { in: itemIds }, prescriptionId, fulfillmentStatus: "PENDING" },
          data: { fulfillmentStatus: "OUTSIDE", fulfillmentNote: "Người khám không lấy, tự mua bên ngoài" },
        });
        await logClinicalAction(tx, {
          action: "PRESCRIPTION_ISSUED",
          actorId: patientId,
          prescriptionId,
          note: "Người khám chọn không lấy thuốc bổ sung",
        });
        events.push(await OutboxEventService.enqueueMedicineSync({
          target: "PRESCRIPTION", targetId: prescriptionId, actor,
          dedupeKey: `supplement:${supplementId}:declined:${prescriptionId}`,
        }, tx));
      }
      return events;
    });
    for (const sync of syncs) {
      await OutboxEventService.dispatchById(sync.id).catch((error) => {
        logger.error("[INVOICE_MEDICINE] cannot sync after patient declined medicine:", error);
      });
    }
    for (const [prescriptionId, prescription] of prescriptions) {
      const event = {
        type: "INVOICE_CREATED" as const,
        title: "Người khám không lấy thuốc bổ sung",
        body: `Đơn ${prescription.prescriptionCode}: người khám chọn tự mua, khoản bổ sung ${supplement.supplementCode} đã được gỡ.`,
        entityType: "PRESCRIPTION" as const,
        entityId: prescriptionId,
        eventKey: `supplement:${supplementId}:declined:${prescriptionId}`,
      };
      runInBackground("declined medicine notice", async () => {
        await StaffNotificationService.notifyRoles(["STAFF", "ADMIN"], event);
        await StaffNotificationService.notifyUsers([prescription.doctor.userId], event);
      });
    }
  }

  async createItem(
    prescriptionId: string,
    input: PrescriptionItemInput,
    actor: Actor,
  ) {
    await this.ensureDraft(prescriptionId, actor);
    const medicineId = await this.resolveMedicineId(input.medicineId);

    await prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, prescriptionId);
      await tx.prescriptionItem.create({
        data: {
          prescriptionId,
          medicineId: medicineId ?? null,
          medicineName: input.medicineName,
          dosage: normalizeOptionalString(input.dosage),
          frequency: normalizeOptionalString(input.frequency),
          duration: normalizeOptionalString(input.duration),
          quantity: input.quantity,
          unit: await this.supplyUnit(tx, medicineId, input.unit),
          instruction: normalizeOptionalString(input.instruction),
          sortOrder: input.sortOrder ?? (await tx.prescriptionItem.count({ where: { prescriptionId } })),
          ...itemFulfillment(medicineId, input.buyOutside),
        },
      });
    });

    return this.getById(prescriptionId, actor);
  }

  async updateItem(
    prescriptionId: string,
    itemId: string,
    input: Partial<PrescriptionItemInput>,
    actor: Actor,
  ) {
    await this.ensureDraft(prescriptionId, actor);
    const medicineId = await this.resolveMedicineId(input.medicineId);

    await prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, prescriptionId);
      const current = await this.getItem(prescriptionId, itemId, tx);
      // Thuốc sau khi sửa: undefined = giữ nguyên gắn kết cũ; null = bỏ gắn thuốc kho (thành mua ngoài).
      const medicineIdAfter = input.medicineId === undefined ? current.medicineId : (medicineId ?? null);
      const buyOutside = input.buyOutside ?? (input.medicineId === undefined && current.fulfillmentStatus === "OUTSIDE");
      await tx.prescriptionItem.update({
        where: { id: itemId },
        data: {
          ...itemFulfillment(medicineIdAfter, buyOutside),
          medicineId: medicineIdAfter,
          medicineName: input.medicineName,
          dosage: normalizeOptionalString(input.dosage),
          frequency: normalizeOptionalString(input.frequency),
          duration: normalizeOptionalString(input.duration),
          quantity: input.quantity,
          unit: await this.supplyUnit(tx, medicineIdAfter, input.unit),
          instruction: normalizeOptionalString(input.instruction),
          sortOrder: input.sortOrder,
        },
      });
    });

    return this.getById(prescriptionId, actor);
  }

  async deleteItem(prescriptionId: string, itemId: string, actor: Actor) {
    await this.ensureDraft(prescriptionId, actor);
    return prisma.$transaction(async (tx) => {
      await this.lockDraft(tx, prescriptionId);
      const item = await this.getItem(prescriptionId, itemId, tx);
      await tx.prescriptionItem.delete({ where: { id: itemId } });
      return item;
    });
  }

  private withActorScope(where: Prisma.PrescriptionWhereInput, actor: Actor) {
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

  // Báo người khám từng hóa đơn có tiền của đơn này đang chờ hoàn. Lỗi gửi không được làm hỏng thao tác của bác sĩ.
  private async notifyRefundPending(prescriptionId: string) {
    try {
      const items = await prisma.prescriptionItem.findMany({ where: { prescriptionId }, select: { id: true } });
      const itemIds = items.map((item) => item.id);
      const invoices = await prisma.invoice.findMany({
        where: {
          status: "PAID",
          OR: [
            { items: { some: { prescriptionItemId: { in: itemIds } } } },
            { supplements: { some: { items: { some: { prescriptionItemId: { in: itemIds } } } } } },
          ],
        },
        select: { id: true, invoiceCode: true, patientId: true, appointment: { select: { bookingCode: true } } },
      });
      const lines = await InvoiceMedicineService.refundableMedicineLines(prisma, invoices.map((invoice) => invoice.id));
      for (const invoice of invoices) {
        const amount = lines
          .filter((line) => line.invoiceId === invoice.id && itemIds.includes(line.prescriptionItemId))
          .reduce((sum, line) => sum + line.amount, 0);
        if (amount === 0 || !invoice.patientId) continue;
        await PatientEventNotificationService.createMedicineRefundPending(
          {
            userId: invoice.patientId,
            invoiceId: invoice.id,
            invoiceCode: invoice.invoiceCode,
            bookingCode: invoice.appointment.bookingCode,
            finalAmount: amount,
            prescriptionId,
          },
          prisma,
        );
      }
    } catch (error) {
      logger.error("[INVOICE_MEDICINE] cannot notify pending medicine refund:", error);
    }
  }

  private async getRecordForWrite(recordIdOrCode: string, actor: Actor) {
    const normalizedRecordKey = recordIdOrCode.trim();
    const where: Prisma.MedicalRecordWhereInput = {
      OR: [
        { id: normalizedRecordKey },
        { recordCode: normalizedRecordKey.toUpperCase() },
      ],
    };

    if (actor.role === "DOCTOR") {
      where.doctor = {
        userId: actor.userId,
      };
    }

    const record = await prisma.medicalRecord.findFirst({
      where,
      select: {
        id: true,
        appointmentId: true,
        patientId: true,
        doctorId: true,
        status: true,
        appointment: {
          select: {
            status: true,
          },
        },
        prescriptions: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!record) {
      throw new AppError("Không tìm thấy hồ sơ khám", 404);
    }

    if (record.status === "ARCHIVED") {
      throw new AppError("Hồ sơ khám đã lưu trữ, không thể kê đơn", 400);
    }

    if (!["IN_PROGRESS", "COMPLETED"].includes(record.appointment.status)) {
      throw new AppError("Chỉ có thể kê đơn sau khi bắt đầu khám", 400);
    }

    return record;
  }

  private async ensureDraft(id: string, actor: Actor) {
    const prescription = await this.getById(id, actor);

    if (prescription.status !== "DRAFT") {
      throw new AppError("Chỉ có thể chỉnh sửa đơn thuốc đang DRAFT", 400);
    }

    if (prescription.medicalRecord.status === "ARCHIVED") {
      throw new AppError(
        "Hồ sơ khám đã lưu trữ, không thể chỉnh sửa đơn thuốc",
        400,
      );
    }

    return prescription;
  }

  /** Mọi thay đổi đơn nháp đi qua đây: khóa đơn rồi xét lại, để không sửa được đơn vừa phát hành ở nơi khác. */
  private async lockDraft(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Prescription" WHERE "id" = ${id} FOR UPDATE`);
    const current = await tx.prescription.findUnique({ where: { id }, select: { status: true } });
    if (current?.status !== "DRAFT") {
      throw new AppError("Đơn thuốc đã được xử lý, vui lòng tải lại.", 409, "PRESCRIPTION_STATE_CONFLICT");
    }
  }

  private async getItem(prescriptionId: string, itemId: string, client: Prisma.TransactionClient | typeof prisma = prisma) {
    const item = await client.prescriptionItem.findFirst({
      where: {
        id: itemId,
        prescriptionId,
      },
    });

    if (!item) {
      throw new AppError("Không tìm thấy thuốc trong đơn", 404);
    }

    return item;
  }

  private generateUniquePrescriptionCode(tx: Prisma.TransactionClient) {
    return generateUniqueCode(
      () => generateDatedCode(CODE_PREFIX.prescription),
      async (prescriptionCode) => Boolean(await tx.prescription.findUnique({ where: { prescriptionCode }, select: { id: true } })),
      "Không thể tạo mã đơn thuốc",
    );
  }
}

export default new PrescriptionService();
