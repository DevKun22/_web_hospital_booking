import { isPatientChangeDeadlineReached } from "../../utils/cancelDeadline.js";
import { packageCost } from "../../utils/packageCost.js";
import PolicyService from "../policy.service.js";
import { emailUnavailableError } from "../emailAvailability.js";
import BookingProbeGuard from "../bookingProbeGuard.js";
import BookingLimits from "./bookingLimits.js";
import LegalService from "../legal.service.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";
import { enqueuePendingOtpExpiry } from "../../queues/background.queue.js";
import AuthOtpService from "../authOtp.service.js";
import { canSkipBookingOtp } from "../bookingIdentity.js";
import { writeAppointmentLog } from "../appointmentLog.service.js";
import { AppError } from "../../utils/appError.js";
import {
  getVietnamNowParts,
  parseDateOnly,
} from "../../utils/time.js";
import StaffNotificationService from "../staffNotification.service.js";
import { runInBackground } from "../../utils/backgroundWork.js";
import {
  signBookingHoldReleaseGrant,
  verifyBookingHoldReleaseGrant,
} from "../../utils/bookingHoldGrant.js";
import {
  HEALTH_CONSENT_VERSION,
  PATIENT_CANCEL_ALLOWED_STATUSES,
  appointmentSelect,
  flattenPatientInfo,
  getOtpLogNote,
  isSamePersonName,
  normalizeOptionalString,
  parseOptionalDate,
  patientInfoSelect,
  resolveBookingIdentity,
  type CreateAppointmentInput,
  type PatientBookingActor,
} from "./appointment.shared.js";
import FollowUpService from "../followUp.service.js";
import { claimSeat } from "./slotSeats.js";
import { AppointmentServiceSupport } from "./appointment.support.js";
import type { AppointmentLifecycleUseCases } from "./appointmentLifecycle.service.js";
import { logger } from "../../observability/logger.js";
import BookingWindowService from "../bookingWindow.service.js";
const verifiedAppointmentSelect = {
  id: true,
  patientId: true,
  dependentProfileId: true,
  patientName: true,
  patientPhone: true,
  patientEmail: true,
  patientInfo: { select: patientInfoSelect },
  status: true,
  holdExpiresAt: true,
  confirmedAt: true,
  createdAt: true,
} satisfies Prisma.AppointmentSelect;

type VerifiedAppointmentRow = Prisma.AppointmentGetPayload<{
  select: typeof verifiedAppointmentSelect;
}>;

/**
 * Căn cứ xác nhận lịch hẹn:
 * - OTP: người đặt vừa nhập đúng mã gửi tới email.
 * - ACCOUNT_SESSION: người đặt đang đăng nhập (phiên đã qua OTP) và đặt cho chính
 *   mình bằng đúng email của tài khoản, nên không cần OTP lần nữa.
 */
type BookingVerificationProof = "OTP" | "ACCOUNT_SESSION";

// Trong khoảng này, gửi lại yêu cầu vừa thành công (mất mạng, bấm lại) nhận lại đúng kết quả cũ thay vì báo lỗi.
const REPEAT_WINDOW_MS = 15 * 60_000;

// Số lịch chờ xác thực OTP (đang giữ khung giờ) tối đa cho một email. Đây là chốt chặn thật cho việc giữ chỗ hàng loạt: giới hạn theo
// trạng thái lưu trữ chứ không theo số lần bấm, nên người dùng làm đúng quy trình không bao giờ bị khóa oan.

export class AppointmentBookingUseCases extends AppointmentServiceSupport {
  constructor(
    private readonly lifecycle: Pick<
      AppointmentLifecycleUseCases,
      "expirePendingOtpAppointment"
    >,
  ) {
    super();
  }

  async create(
    input: CreateAppointmentInput,
    ipAddress: string,
    actor?: PatientBookingActor,
  ) {
    // IP đã bị chặn vì dò email thì từ chối sớm, trước mọi truy vấn.
    await BookingProbeGuard.assertNotBlocked(ipAddress);
    // Chỉ tính dữ liệu sức khỏe do người đặt khai báo ở yêu cầu này; hồ sơ đã lưu của
    // tài khoản/người thân được gộp vào sau đó và không đòi đồng ý lại mỗi lần đặt.
    const hasHealthData = [input.allergies, input.medicalHistory, input.familyHistory].some(
      (value) => normalizeOptionalString(value),
    );
    const bookingIdentity = await resolveBookingIdentity(input, actor);
    input = bookingIdentity.input;
    // Khai báo dị ứng/tiền sử là dữ liệu sức khỏe: chỉ lưu khi người đặt đồng ý rõ ràng.
    if (hasHealthData && input.healthConsent !== true) {
      throw new AppError(
        "Cần đồng ý cho phép cơ sở khám lưu thông tin sức khỏe trước khi đặt lịch",
        400,
        "HEALTH_CONSENT_REQUIRED",
      );
    }
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: input.doctorId },
      select: {
        id: true,
        departmentId: true,
        consultationFee: true,
        isAvailable: true,
        user: { select: { isActive: true } },
        department: { select: { isActive: true } },
      },
    });

    if (!doctor || !doctor.isAvailable || !doctor.user.isActive) {
      throw new AppError("Bác sĩ không sẵn sàng nhận lịch", 400);
    }

    if (
      doctor.departmentId !== input.departmentId ||
      !doctor.department.isActive
    ) {
      throw new AppError("Bác sĩ không thuộc chuyên khoa đã chọn", 400);
    }

    const department = await prisma.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true, isActive: true },
    });

    if (!department || !department.isActive) {
      throw new AppError("Chuyên khoa không hoạt động", 400);
    }

    const packageItem = input.packageId
      ? await prisma.package.findUnique({
          where: { id: input.packageId },
          select: {
            id: true,
            basePrice: true,
            serviceFee: true,
            isActive: true,
            departmentId: true,
            items: {
              select: {
                price: true,
                included: true,
              },
            },
          },
        })
      : null;

    if (input.packageId && !packageItem) {
      throw new AppError("Không tìm thấy gói khám", 404);
    }

    if (packageItem && !packageItem.isActive) {
      throw new AppError("Gói khám không hoạt động", 400);
    }

    if (
      packageItem?.departmentId &&
      packageItem.departmentId !== input.departmentId
    ) {
      throw new AppError("Gói khám không thuộc chuyên khoa đã chọn", 400);
    }

    const timeSlot = await prisma.doctorTimeSlot.findUnique({
      where: { id: input.timeSlotId },
      select: {
        id: true,
        doctorId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        facilityId: true,
      },
    });

    // Gửi lặp (bấm đúp, mất mạng rồi thử lại): khung giờ đang được CHÍNH email này giữ chờ OTP thì trả lại lịch giữ chỗ đó thay vì báo
    // "không khả dụng". Không gửi thêm OTP; người dùng dùng mã đã gửi hoặc bấm gửi lại.
    if (timeSlot && timeSlot.doctorId === input.doctorId) {
      const resumed = await this.resumeOwnOpenHold(timeSlot, {
        patientEmail: input.patientEmail.trim().toLowerCase(),
        patientPhone: input.patientPhone,
        patientName: input.patientName,
        dependentProfileId: bookingIdentity.dependentProfileId,
      });
      if (resumed) return resumed;
      // Người đã đăng nhập không có bước OTP: lần gửi trước có thể đã đặt xong mà phản hồi bị mất. Trả lại đúng lịch đó.
      const booked = await this.findOwnRecentBooking(timeSlot.id, bookingIdentity);
      if (booked) return booked;
    }

    if (
      !timeSlot ||
      timeSlot.doctorId !== input.doctorId ||
      timeSlot.status !== "AVAILABLE"
    ) {
      throw new AppError("Khung giờ không khả dụng", 409, "SLOT_UNAVAILABLE");
    }

    // Khám theo gói thì trả giá gói, không cộng phí khám của bác sĩ.
    const estimatedPrice = packageItem ? packageCost(packageItem).packagePrice : doctor.consultationFee;
    const serviceFee = packageItem?.serviceFee ?? 0;
    const bhytDiscount = 0;
    const finalAmount = estimatedPrice + serviceFee - bhytDiscount;
    const patientDateOfBirth = parseOptionalDate(input.dateOfBirth);
    const patientEmail = input.patientEmail.trim().toLowerCase();
    const skipOtp = canSkipBookingOtp({
      isAuthenticated: Boolean(bookingIdentity.patientId),
      dependentProfileId: bookingIdentity.dependentProfileId,
    });
    // Đặt lịch cần OTP (khách chưa đăng nhập) thì phải đồng ý điều khoản; người đã đăng nhập đã đồng ý lúc đăng nhập.
    const termsVersion = skipOtp ? null : await LegalService.assertTermsConsent(input);
    const policy = await PolicyService.get();
    const holdExpiresAt = new Date(Date.now() + policy.bookingHoldMinutes * 60_000);

    await BookingWindowService.assertOpen(timeSlot);

    if (
      patientDateOfBirth &&
      patientDateOfBirth >= parseDateOnly(getVietnamNowParts().date)
    ) {
      throw new AppError("Ngày sinh phải nhỏ hơn ngày hiện tại", 400);
    }

    // Email là định danh duy nhất: OTP gửi về chính email này nên người xác thực thành công là chủ email.
    const existingUser = await prisma.user.findUnique({
      where: { email: patientEmail },
      select: { id: true, role: true },
    });

    if (existingUser && existingUser.role !== "PATIENT") {
      // Thông báo vẫn trung tính; nhưng ghi lượt này để chặn IP dò từng email.
      await BookingProbeGuard.recordUnavailable(patientEmail, ipAddress);
      throw emailUnavailableError(patientEmail, "STAFF_ACCOUNT");
    }

    // Số lịch đang chờ OTP của email này đã đủ: yêu cầu xác thực hoặc hủy trước khi giữ thêm. Người đã đăng nhập (không cần OTP) không bị tính.
    if (!skipOtp) {
      const openHolds = await prisma.appointment.count({
        where: { patientEmail, status: "PENDING_OTP", holdExpiresAt: { gt: new Date() } },
      });
      if (openHolds >= policy.maxOpenHoldsPerEmail) {
        throw new AppError(
          `Bạn đang có ${openHolds} lịch chờ xác thực OTP. Hãy xác thực hoặc hủy các lịch đó (hoặc chờ hết thời gian giữ chỗ) rồi đặt thêm.`,
          409,
          "TOO_MANY_OPEN_HOLDS",
        );
      }
    }

    let appointmentId = "";
    let bookingCode = "";
    let confirmed = false;

    try {
      const appointment = await prisma.$transaction(async (tx) => {
        const seat = await claimSeat(tx, input.timeSlotId, input.doctorId);
        if (!seat) throw new AppError("Khung giờ đã đủ người đặt", 409, "SLOT_UNAVAILABLE");

        const patient = bookingIdentity.patientId
          ? await tx.user.findUniqueOrThrow({
              where: { id: bookingIdentity.patientId },
              select: { id: true, role: true },
            })
          : await tx.user.upsert({
              where: { email: patientEmail },
              update: {},
              create: {
                fullName: input.patientName,
                email: patientEmail,
                phone: input.patientPhone,
                role: "PATIENT",
              },
              select: {
                id: true,
                role: true,
              },
            });

        if (patient.role !== "PATIENT") {
          throw emailUnavailableError(patientEmail, "STAFF_ACCOUNT");
        }

        if (termsVersion) {
          await tx.user.update({ where: { id: patient.id }, data: { termsAcceptedAt: new Date(), termsVersion } });
        }

        // Giới hạn theo người khám và tài khoản, dưới khóa tài khoản: áp dụng cho cả đặt bằng OTP lẫn đặt khi đã đăng nhập.
        await BookingLimits.assertAllowed(tx, {
          patientId: patient.id,
          dependentProfileId: bookingIdentity.dependentProfileId ?? null,
          doctorId: input.doctorId,
          date: timeSlot.date,
          startTime: seat.startTime,
          endTime: seat.endTime,
        });

        if (input.followUpRecordId) {
          await FollowUpService.assertBookable(tx, input.followUpRecordId, {
            patientId: bookingIdentity.patientId,
            dependentProfileId: bookingIdentity.dependentProfileId,
          });
        }

        const createdAppointment = await tx.appointment.create({
          data: {
            bookingCode: await this.generateUniqueBookingCode(tx),
            appointmentDate: timeSlot.date,
            ...seat,
            status: "PENDING_OTP",
            holdExpiresAt,
            reason: normalizeOptionalString(input.reason),
            patientName: input.patientName,
            patientPhone: input.patientPhone,
            patientEmail,
            // Nhân khẩu, bảo hiểm và khai báo sức khỏe nằm ở bảng riêng (dữ liệu nhạy cảm).
            patientInfo: {
              create: {
                gender: input.gender,
                dateOfBirth: patientDateOfBirth,
                address: normalizeOptionalString(input.address),
                cccd: normalizeOptionalString(input.cccd),
                hasBHYT: input.hasBHYT ?? false,
                healthInsuranceCode: normalizeOptionalString(
                  input.healthInsuranceCode,
                ),
                registeredHospital: normalizeOptionalString(
                  input.registeredHospital,
                ),
                ...(hasHealthData
                  ? {
                      healthConsentAt: new Date(),
                      healthConsentVersion: HEALTH_CONSENT_VERSION,
                    }
                  : {}),
                allergies: normalizeOptionalString(input.allergies),
                medicalHistory: normalizeOptionalString(input.medicalHistory),
                familyHistory: normalizeOptionalString(input.familyHistory),
              },
            },
            estimatedPrice,
            serviceFee,
            bhytDiscount,
            finalAmount,
            patientId: patient.id,
            dependentProfileId: bookingIdentity.dependentProfileId,
            doctorId: input.doctorId,
            departmentId: input.departmentId,
            packageId: input.packageId || null,
            timeSlotId: input.timeSlotId,
            followUpRecordId: input.followUpRecordId ?? null,
            facilityId: timeSlot.facilityId,
          },
          select: {
            id: true,
            bookingCode: true,
          },
        });

        await writeAppointmentLog(tx, {
          appointmentId: createdAppointment.id,
          action: "APPOINTMENT_CREATED",
          note: "Người khám tạo lịch hẹn và chờ xác thực OTP",
        });
        if (input.followUpRecordId) await FollowUpService.syncReminder(tx, input.followUpRecordId);

        return createdAppointment;
      });

      appointmentId = appointment.id;
      bookingCode = appointment.bookingCode;

      if (skipOtp) {
        const verified = await prisma.appointment.findUniqueOrThrow({
          where: { id: appointmentId },
          select: verifiedAppointmentSelect,
        });
        const confirmedAppointment = await this.confirmVerifiedAppointment(
          verified,
          "ACCOUNT_SESSION",
        );
        confirmed = true;
        try {
          runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(
            confirmedAppointment.id,
            "CREATED",
            { includeReception: true },
          ));
        } catch (error) {
          // Lịch đã xác nhận; lỗi báo lễ tân không được làm mất lịch của người khám.
          logger.error(
            `[APPOINTMENT_NOTIFY] appointment=${appointmentId} failed:`,
            error,
          );
        }
        return {
          appointmentId,
          bookingCode,
          patientPhone: input.patientPhone,
          otpRequired: false as const,
          holdExpiresAt: null,
          appointment: confirmedAppointment,
        };
      }

      try {
        const scheduled = await enqueuePendingOtpExpiry(
          appointmentId,
          holdExpiresAt,
        );
        logger.info(
          `[APPOINTMENT_EXPIRY] appointment=${appointmentId} scheduled=${scheduled}`,
        );
      } catch (error) {
        logger.error(
          `[APPOINTMENT_EXPIRY] appointment=${appointmentId} scheduling failed:`,
          error,
        );
      }

      const otp = await AuthOtpService.sendOtp(patientEmail, "BOOK_APPOINTMENT", ipAddress).catch((error: unknown) => {
        // Câu gốc nói "gửi lại OTP" dù người dùng không bấm gửi lại; ở đây họ đang đặt một lịch khác khi lịch trước chưa xác thực.
        if (error instanceof AppError && error.code === "OTP_COOLDOWN") {
          throw new AppError(
            `Bạn vừa nhận mã xác thực cho một lịch khác. Hãy nhập mã đó để hoàn tất lịch trước, hoặc đợi ${error.retryAfterSeconds ?? 60} giây để đặt tiếp.`,
            429,
            "OTP_COOLDOWN",
            { retryAfterSeconds: error.retryAfterSeconds },
          );
        }
        throw error;
      });

      await writeAppointmentLog(prisma, {
        appointmentId,
        action: "OTP_SENT",
        note: getOtpLogNote("OTP xác thực đặt lịch", otp.deliveryStatus),
      });

      return {
        appointmentId,
        bookingCode,
        patientPhone: input.patientPhone,
        otpRequired: true as const,
        holdExpiresAt,
        holdReleaseToken: signBookingHoldReleaseGrant({
          appointmentId,
          expiresAt: holdExpiresAt,
        }),
        otpDeliveryStatus: otp.deliveryStatus,
        debugOtp: otp.debugOtp,
        expiresIn: otp.expiresIn,
        resendAfterSeconds: otp.resendAfterSeconds,
      };
    } catch (error) {
      if (appointmentId && !confirmed) {
        await this.releasePendingAppointment(appointmentId);
      }

      throw error;
    }
  }

  private async findOwnRecentBooking(timeSlotId: string, identity: { patientId?: string; dependentProfileId: string | null }) {
    if (!canSkipBookingOtp({ isAuthenticated: Boolean(identity.patientId), dependentProfileId: identity.dependentProfileId })) return null;
    const appointment = await prisma.appointment.findFirst({
      where: {
        timeSlotId,
        patientId: identity.patientId,
        dependentProfileId: null,
        status: "CONFIRMED",
        confirmedAt: { gte: new Date(Date.now() - REPEAT_WINDOW_MS) },
      },
      select: appointmentSelect,
    });
    if (!appointment) return null;
    return {
      appointmentId: appointment.id,
      bookingCode: appointment.bookingCode,
      patientPhone: appointment.patientPhone,
      otpRequired: false as const,
      holdExpiresAt: null,
      appointment: flattenPatientInfo(appointment),
    };
  }

  private async resumeOwnOpenHold(
    slot: { id: string; status: string },
    who: { patientEmail: string; patientPhone: string; patientName: string; dependentProfileId: string | null },
  ) {
    const { patientEmail, patientPhone } = who;
    const holds = await prisma.appointment.findMany({
      where: { timeSlotId: slot.id, status: "PENDING_OTP", patientEmail: { equals: patientEmail, mode: "insensitive" }, holdExpiresAt: { gt: new Date() } },
      select: { id: true, bookingCode: true, holdExpiresAt: true, patientName: true, dependentProfileId: true },
      orderBy: { createdAt: "desc" },
    });
    // Khung còn chỗ thì một email có thể đặt cho hai người: chỉ trả lại chỗ của đúng người được khám. Khung đã đủ thì trả chỗ đang giữ.
    const existing =
      holds.find((hold) => hold.dependentProfileId === who.dependentProfileId && isSamePersonName(hold.patientName, who.patientName)) ??
      (slot.status === "BOOKED" ? holds[0] : undefined);
    if (!existing?.holdExpiresAt) return null;

    const latestOtp = await prisma.otpCode.findFirst({
      where: { email: patientEmail, purpose: "BOOK_APPOINTMENT" },
      orderBy: { createdAt: "desc" },
      select: { deliveryStatus: true, createdAt: true, expiresAt: true, usedAt: true },
    });
    const otpSecondsLeft = latestOtp && !latestOtp.usedAt ? Math.max(Math.ceil((latestOtp.expiresAt.getTime() - Date.now()) / 1000), 0) : 0;

    return {
      appointmentId: existing.id,
      bookingCode: existing.bookingCode,
      patientPhone,
      otpRequired: true as const,
      holdExpiresAt: existing.holdExpiresAt,
      holdReleaseToken: signBookingHoldReleaseGrant({ appointmentId: existing.id, expiresAt: existing.holdExpiresAt }),
      otpDeliveryStatus: latestOtp?.deliveryStatus ?? ("PENDING" as const),
      debugOtp: undefined,
      expiresIn: otpSecondsLeft,
      resendAfterSeconds: latestOtp ? Math.max(0, (await PolicyService.get()).otpResendSeconds - Math.floor((Date.now() - latestOtp.createdAt.getTime()) / 1000)) : 0,
      resumed: true as const,
    };
  }

  /**
   * Chuyển lịch từ PENDING_OTP sang CONFIRMED (tự xác nhận) và cập nhật hồ sơ người khám.
   * Chỉ căn cứ OTP mới được ghi email/SĐT "đã xác thực" vào tài khoản; căn cứ phiên
   * đăng nhập thì giữ nguyên các cờ xác thực vì chưa có bằng chứng mới.
   */
  private async confirmVerifiedAppointment(
    appointment: VerifiedAppointmentRow,
    proof: BookingVerificationProof,
  ) {
    return prisma.$transaction(async (tx) => {
      // Cùng khóa với lúc tạo lịch: hai lịch của một tài khoản mới xác nhận đồng thời không tranh nhau tạo hồ sơ người khám.
      await BookingLimits.lockAccount(tx, appointment.patientId);
      await this.claimAppointmentTransition(tx, {
        id: appointment.id,
        expectedStatuses: ["PENDING_OTP"],
        // Đặt online đã xác thực thì xác nhận luôn: lễ tân không phải bấm thêm một bước cho mọi lịch.
        nextStatus: "CONFIRMED",
        data: { holdExpiresAt: null, confirmedAt: new Date() },
      });

      let cccdTaken = false;
      if (appointment.dependentProfileId) {
        // OTP thuộc tài khoản quản lý. Thông tin người thân không bao giờ ghi đè tên hay hồ sơ của chủ tài khoản.
        if (proof === "OTP") {
          await tx.user.update({
            where: { id: appointment.patientId },
            data: { isEmailVerified: true },
          });
        }
      } else {
        cccdTaken = await this.applyBookingToAccount(tx, appointment, proof);
      }

      await writeAppointmentLog(tx, {
        appointmentId: appointment.id,
        action: "OTP_VERIFIED",
        note:
          (proof === "OTP"
            ? "Người khám đã xác thực OTP đặt lịch"
            : "Người khám đang đăng nhập, đặt cho chính mình nên không cần OTP") +
          (cccdTaken ? ". CCCD khai báo đã thuộc hồ sơ khác, cần đối chiếu giấy tờ khi tiếp đón" : ""),
      });

      await this.createTransitionLog(tx, {
        appointmentId: appointment.id,
        action: "CONFIRMED",
        note: "Lịch hẹn được xác nhận tự động sau khi xác thực",
      });
      await this.createAppointmentConfirmationNotification(tx, appointment.id);
      await this.createAppointmentReminderNotification(tx, appointment.id);

      return flattenPatientInfo(
        await tx.appointment.findUniqueOrThrow({
          where: { id: appointment.id },
          select: appointmentSelect,
        }),
      );
    });
  }

  /**
   * Đưa thông tin vừa khai vào tài khoản. Thông tin của lần khám luôn nằm riêng trong lịch, nên tài khoản chỉ nhận phần chắc chắn là của chủ:
   * - Tài khoản mới (email chưa từng xác thực): nhận tất cả.
   * - Tên người đi khám khác tên chủ tài khoản (đặt hộ): giữ nguyên tài khoản và hồ sơ.
   * - Cùng tên, đặt bằng OTP: chỉ bổ sung ô còn trống. Cùng tên, đang đăng nhập: cập nhật theo ô vừa sửa.
   * Trả về true khi CCCD khai báo đã thuộc hồ sơ khác: lịch vẫn được đặt, chỉ không ghi CCCD đó.
   */
  private async applyBookingToAccount(
    tx: Prisma.TransactionClient,
    appointment: VerifiedAppointmentRow,
    proof: BookingVerificationProof,
  ): Promise<boolean> {
    const userId = appointment.patientId;
    const info = appointment.patientInfo;
    const account = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { fullName: true, phone: true, isEmailVerified: true, patientProfile: true },
    });
    const isNewAccount = !account.isEmailVerified;
    const isOwner = isNewAccount || isSamePersonName(account.fullName, appointment.patientName);

    if (proof === "OTP") {
      await tx.user.update({
        where: { id: userId },
        data: {
          isEmailVerified: true,
          ...(isNewAccount ? { fullName: appointment.patientName } : {}),
          ...(account.phone ? {} : { phone: appointment.patientPhone }),
        },
      });
    }

    let cccdTaken = false;
    if (info?.cccd) {
      // Hai tài khoản khai cùng một CCCD cùng lúc thì xếp hàng, người sau thấy CCCD đã có chủ.
      await tx.$queryRaw`SELECT 1 AS ok FROM (SELECT pg_advisory_xact_lock(hashtext(${"patient-cccd:" + info.cccd}))) AS locked`;
      const cccdOwner = await tx.patientProfile.findUnique({ where: { cccd: info.cccd }, select: { userId: true } });
      cccdTaken = Boolean(cccdOwner && cccdOwner.userId !== userId);
    }
    // Đặt hộ: không ghi gì vào hồ sơ, chỉ bảo đảm tài khoản có hồ sơ.
    const declared = !isOwner ? {} : {
      gender: info?.gender,
      dateOfBirth: info?.dateOfBirth,
      cccd: cccdTaken ? null : info?.cccd,
      address: info?.address,
      hasBHYT: info?.hasBHYT,
      healthInsuranceCode: info?.healthInsuranceCode,
      registeredHospital: info?.registeredHospital,
      allergies: info?.allergies,
      medicalHistory: info?.medicalHistory,
      familyHistory: info?.familyHistory,
    };
    const current = account.patientProfile;
    const fillBlankOnly = proof === "OTP" && !isNewAccount;
    const data = Object.fromEntries(
      Object.entries(declared).filter(
        ([field, value]) => value && !(fillBlankOnly && current?.[field as keyof typeof current]),
      ),
    ) as Prisma.PatientProfileUncheckedUpdateInput;
    await tx.patientProfile.upsert({
      where: { userId },
      update: data,
      create: { ...(data as Omit<Prisma.PatientProfileUncheckedCreateInput, "userId">), userId },
    });
    return cccdTaken;
  }

  async abandonPendingOtp(id: string, holdReleaseToken: string) {
    try {
      verifyBookingHoldReleaseGrant(holdReleaseToken, id);
    } catch {
      throw new AppError(
        "Quyền hủy giữ lịch không hợp lệ hoặc đã hết hạn",
        401,
        "BOOKING_HOLD_GRANT_INVALID",
      );
    }

    return prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUnique({
        where: { id },
        select: { status: true, timeSlotId: true },
      });
      if (!appointment) {
        throw new AppError("Không tìm thấy lịch chờ xác thực", 404);
      }
      if (appointment.status === "CANCELLED_BY_PATIENT") {
        return { released: true, alreadyReleased: true };
      }
      if (appointment.status !== "PENDING_OTP") {
        throw new AppError(
          "Lịch hẹn không còn ở trạng thái chờ xác thực",
          409,
          "APPOINTMENT_STATE_CONFLICT",
        );
      }

      const releasedAt = new Date();
      const claimed = await tx.appointment.updateMany({
        where: { id, status: "PENDING_OTP" },
        data: {
          status: "CANCELLED_BY_PATIENT",
          cancelledAt: releasedAt,
          cancelledReason: "Người đặt chủ động bỏ lịch trước khi xác thực OTP",
        },
      });
      if (claimed.count !== 1) {
        throw new AppError(
          "Trạng thái lịch hẹn đã thay đổi, vui lòng tải lại dữ liệu",
          409,
          "APPOINTMENT_STATE_CONFLICT",
        );
      }

      await this.releaseAppointmentSlot(tx, id, appointment.timeSlotId);
      await this.createTransitionLog(tx, {
        appointmentId: id,
        action: "CANCELLED_BY_PATIENT",
        note: "Người đặt chủ động bỏ lịch trước khi xác thực OTP",
      });

      return { released: true, alreadyReleased: false };
    });
  }

  async resendOtp(id: string, ipAddress: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: {
        id: true,
        patientEmail: true,
        status: true,
        holdExpiresAt: true,
        createdAt: true,
      },
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    if (appointment.status !== "PENDING_OTP") {
      throw new AppError("Lịch hẹn không ở trạng thái chờ OTP", 400);
    }

    if (this.isPendingOtpHoldExpired(appointment)) {
      await this.lifecycle.expirePendingOtpAppointment(appointment.id);
      throw new AppError(
        "Thời gian giữ lịch đã hết, vui lòng chọn lại khung giờ",
        410,
        "BOOKING_HOLD_EXPIRED",
      );
    }

    const otp = await AuthOtpService.sendOtp(
      appointment.patientEmail,
      "BOOK_APPOINTMENT",
      ipAddress,
    );

    await writeAppointmentLog(prisma, {
      appointmentId: appointment.id,
      action: "OTP_SENT",
      note: getOtpLogNote(
        "OTP xác thực đặt lịch gửi lại",
        otp.deliveryStatus,
      ),
    });

    return {
      otpDeliveryStatus: otp.deliveryStatus,
      debugOtp: otp.debugOtp,
      expiresIn: otp.expiresIn,
        resendAfterSeconds: otp.resendAfterSeconds,
      holdExpiresAt: appointment.holdExpiresAt,
    };
  }

  async verifyOtp(id: string, otp: string, ipAddress?: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      select: verifiedAppointmentSelect,
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    // Lần trước đã xác nhận xong nhưng phản hồi bị mất: đúng mã vừa dùng thì trả lại lịch, không báo lỗi.
    if (
      appointment.status === "CONFIRMED" &&
      appointment.confirmedAt &&
      Date.now() - appointment.confirmedAt.getTime() < REPEAT_WINDOW_MS &&
      (await AuthOtpService.matchesUsedOtp(appointment.patientEmail, otp, "BOOK_APPOINTMENT", appointment.confirmedAt, ipAddress))
    ) {
      const confirmed = await prisma.appointment.findUniqueOrThrow({ where: { id }, select: appointmentSelect });
      return { appointment: flattenPatientInfo(confirmed), repeated: true };
    }

    if (appointment.status !== "PENDING_OTP") {
      throw new AppError("Lịch hẹn không ở trạng thái chờ OTP", 400);
    }

    if (this.isPendingOtpHoldExpired(appointment)) {
      await this.lifecycle.expirePendingOtpAppointment(appointment.id);
      throw new AppError(
        "Thời gian giữ lịch đã hết, vui lòng chọn lại khung giờ",
        410,
        "BOOKING_HOLD_EXPIRED",
      );
    }

    await AuthOtpService.verifyOtp(
      appointment.patientEmail,
      otp,
      "BOOK_APPOINTMENT",
      { ipAddress },
    );

    const updatedAppointment = await this.confirmVerifiedAppointment(
      appointment,
      "OTP",
    );

    runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(
      updatedAppointment.id,
      "CREATED",
      { includeReception: true },
    ));
    return { appointment: updatedAppointment, repeated: false };
  }

  async cancelByPatient(id: string, patientId: string, reason: string) {
    const appointment = await prisma.appointment.findFirst({
      where: { id, patientId },
      select: {
        id: true,
        status: true,
        timeSlotId: true,
        appointmentDate: true,
        startTime: true,
      },
    });

    if (!appointment) {
      throw new AppError("Không tìm thấy lịch hẹn", 404);
    }

    const { patientCancelCutoffHours } = await PolicyService.get();
    if (isPatientChangeDeadlineReached(appointment, patientCancelCutoffHours)) {
      throw new AppError(
        patientCancelCutoffHours === 0
          ? "Đã đến giờ khám, không thể tự hủy lịch. Vui lòng liên hệ cơ sở khám để được hỗ trợ."
          : `Không thể tự hủy trong ${patientCancelCutoffHours} giờ trước giờ khám. Vui lòng liên hệ cơ sở khám để được hỗ trợ.`,
        409,
        "PATIENT_CANCEL_CUTOFF",
      );
    }

    const transition = await prisma.$transaction(async (tx) => {
      await this.claimAppointmentTransition(tx, {
        id: appointment.id,
        expectedStatuses: PATIENT_CANCEL_ALLOWED_STATUSES,
        nextStatus: "CANCELLED_BY_PATIENT",
        data: {
          cancelledAt: new Date(),
          cancelledByRole: "PATIENT",
          cancelledById: patientId,
          cancelledReason: reason.trim(),
        },
      });

      await this.releaseAppointmentSlot(
        tx,
        appointment.id,
        appointment.timeSlotId,
      );
      await writeAppointmentLog(tx, {
        appointmentId: appointment.id,
        action: "CANCELLED_BY_PATIENT",
        actorId: patientId,
        note: reason.trim(),
      });

      const notification = await this.createAppointmentCancellationNotification(
        tx,
        appointment.id,
        reason.trim(),
      );

      const updatedAppointment = flattenPatientInfo(
        await tx.appointment.findUniqueOrThrow({
          where: { id: appointment.id },
          select: appointmentSelect,
        }),
      );
      return { appointment: updatedAppointment, notificationId: notification.id };
    });

    runInBackground("appointment notice", () => StaffNotificationService.notifyAppointmentEvent(
      transition.appointment.id,
      "CANCELLED",
      { includeReception: true },
    ));
    return transition.appointment;
  }
}
