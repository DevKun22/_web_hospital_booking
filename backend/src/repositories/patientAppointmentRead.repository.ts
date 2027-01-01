import { Prisma } from "../../generated/prisma/client.js";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { databaseSchema, prisma } from "../config/prisma.js";
import { insuranceStatusOf } from "../utils/healthInsurance.js";
import { OPEN_APPOINTMENT_STATUSES, pastDueWhere } from "../utils/appointmentValidity.js";

type AppointmentReadRow = {
  id: string;
  bookingCode: string;
  appointmentDate: Date;
  startTime: string;
  endTime: string;
  queueNumber: number | null;
  followUpRecordId: string | null;
  status: AppointmentStatus;
  patientName: string;
  dependentProfileId: string | null;
  reason: string | null;
  estimatedPrice: number;
  serviceFee: number;
  hasBHYT: boolean;
  insuranceCheckedAt: Date | null;
  insuranceRejectReason: string | null;
  bhytDiscount: number;
  finalAmount: number;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  cancelledReason: string | null;
  completedAt: Date | null;
  createdAt: Date;
  doctorId: string;
  doctorTitle: string | null;
  doctorSpecialization: string | null;
  doctorFullName: string;
  doctorAvatar: string | null;
  departmentId: string;
  departmentName: string;
  departmentSlug: string | null;
  packageId: string | null;
  packageName: string | null;
  packageSlug: string | null;
  facilityId: string | null;
  facilityName: string | null;
  facilityAddress: string | null;
};

const appointmentProjection = Prisma.sql`
  a."id",
  a."bookingCode",
  a."appointmentDate",
  a."startTime",
  a."endTime",
  a."queueNumber",
  a."followUpRecordId",
  a."status",
  a."patientName",
  a."dependentProfileId",
  a."reason",
  a."estimatedPrice",
  a."serviceFee",
  COALESCE(info."hasBHYT", false) AS "hasBHYT",
  info."insuranceCheckedAt",
  info."insuranceRejectReason",
  a."bhytDiscount",
  a."finalAmount",
  a."confirmedAt",
  a."cancelledAt",
  a."cancelledReason",
  a."completedAt",
  a."createdAt",
  doctor."id" AS "doctorId",
  doctor."title" AS "doctorTitle",
  doctor."specialization" AS "doctorSpecialization",
  doctor_user."fullName" AS "doctorFullName",
  doctor_user."avatar" AS "doctorAvatar",
  department."id" AS "departmentId",
  department."name" AS "departmentName",
  department."slug" AS "departmentSlug",
  package."id" AS "packageId",
  package."name" AS "packageName",
  package."slug" AS "packageSlug",
  facility."id" AS "facilityId",
  facility."name" AS "facilityName",
  facility."address" AS "facilityAddress"
`;

// The driver adapter applies `schema=` to Prisma model operations but raw SQL
// still needs explicit qualification. The value is validated before export by
// config/prisma.ts; table names below are compile-time constants.
const qualifiedTable = (table: string) =>
  Prisma.raw(`"${databaseSchema}"."${table}"`);
const appointmentTable = qualifiedTable("Appointment");
const doctorProfileTable = qualifiedTable("DoctorProfile");
const userTable = qualifiedTable("User");
const departmentTable = qualifiedTable("Department");
const packageTable = qualifiedTable("Package");
const facilityTable = qualifiedTable("Facility");
const appointmentStatusType = qualifiedTable("AppointmentStatus");
const patientInfoTable = qualifiedTable("AppointmentPatientInfo");

const appointmentJoins = Prisma.sql`
  FROM ${appointmentTable} AS a
  LEFT JOIN ${patientInfoTable} AS info ON info."appointmentId" = a."id"
  INNER JOIN ${doctorProfileTable} AS doctor ON doctor."id" = a."doctorId"
  INNER JOIN ${userTable} AS doctor_user ON doctor_user."id" = doctor."userId"
  INNER JOIN ${departmentTable} AS department ON department."id" = a."departmentId"
  LEFT JOIN ${packageTable} AS package ON package."id" = a."packageId"
  LEFT JOIN ${facilityTable} AS facility ON facility."id" = a."facilityId"
`;

const mapAppointment = (row: AppointmentReadRow) => ({
  id: row.id,
  bookingCode: row.bookingCode,
  appointmentDate: row.appointmentDate,
  startTime: row.startTime,
  endTime: row.endTime,
  queueNumber: row.queueNumber,
  followUpRecordId: row.followUpRecordId,
  status: row.status,
  patientName: row.patientName,
  dependentProfileId: row.dependentProfileId,
  recipientType: row.dependentProfileId ? "DEPENDENT" : "SELF",
  reason: row.reason,
  estimatedPrice: row.estimatedPrice,
  serviceFee: row.serviceFee,
  hasBHYT: row.hasBHYT,
  insuranceStatus: insuranceStatusOf(row),
  insuranceRejectReason: row.insuranceRejectReason,
  bhytDiscount: row.bhytDiscount,
  finalAmount: row.finalAmount,
  confirmedAt: row.confirmedAt,
  cancelledAt: row.cancelledAt,
  cancelledReason: row.cancelledReason,
  completedAt: row.completedAt,
  createdAt: row.createdAt,
  doctor: {
    id: row.doctorId,
    title: row.doctorTitle,
    specialization: row.doctorSpecialization,
    user: {
      fullName: row.doctorFullName,
      avatar: row.doctorAvatar,
    },
  },
  department: {
    id: row.departmentId,
    name: row.departmentName,
    slug: row.departmentSlug,
  },
  facility: row.facilityId ? { id: row.facilityId, name: row.facilityName!, address: row.facilityAddress! } : null,
  package: row.packageId
    ? {
        id: row.packageId,
        name: row.packageName!,
        slug: row.packageSlug,
      }
    : null,
});

class PatientAppointmentReadRepository {
  async list(input: {
    patientId: string;
    page: number;
    limit: number;
    status?: AppointmentStatus;
  }) {
    const where: Prisma.AppointmentWhereInput = {
      patientId: input.patientId,
      status: input.status,
    };
    const statusFilter = input.status
      ? Prisma.sql`AND a."status" = CAST(${input.status} AS ${appointmentStatusType})`
      : Prisma.empty;
    const offset = (input.page - 1) * input.limit;

    // Prisma's current driver adapter expands nested relations into several
    // round-trips. This read model keeps the public contract while fetching
    // the four display relations in one parameterized PostgreSQL query.
    const [rows, total] = await Promise.all([
      prisma.$queryRaw<AppointmentReadRow[]>(Prisma.sql`
        SELECT ${appointmentProjection}
        ${appointmentJoins}
        WHERE a."patientId" = ${input.patientId}
        ${statusFilter}
        ORDER BY a."appointmentDate" DESC, a."startTime" DESC
        OFFSET ${offset}
        LIMIT ${input.limit}
      `),
      prisma.appointment.count({ where }),
    ]);

    return { items: rows.map(mapAppointment), total };
  }

  /** Lịch còn chờ khám của tài khoản, gần nhất trước; `total` đếm cả phần chưa trả về. */
  async listUpcoming(patientId: string, limit: number, now = new Date()) {
    const where: Prisma.AppointmentWhereInput = { patientId, status: { in: OPEN_APPOINTMENT_STATUSES }, NOT: pastDueWhere(now) };
    const [found, total] = await Promise.all([
      prisma.appointment.findMany({ where, orderBy: [{ appointmentDate: "asc" }, { startTime: "asc" }], take: limit, select: { id: true } }),
      prisma.appointment.count({ where }),
    ]);
    if (!found.length) return { items: [], total };
    const rows = await prisma.$queryRaw<AppointmentReadRow[]>(Prisma.sql`
      SELECT ${appointmentProjection}
      ${appointmentJoins}
      WHERE a."patientId" = ${patientId} AND a."id" IN (${Prisma.join(found.map((item) => item.id))})
      ORDER BY a."appointmentDate", a."startTime"
    `);
    return { items: rows.map(mapAppointment), total };
  }

  async findById(patientId: string, appointmentId: string) {
    const rows = await prisma.$queryRaw<AppointmentReadRow[]>(Prisma.sql`
      SELECT ${appointmentProjection}
      ${appointmentJoins}
      WHERE a."patientId" = ${patientId}
        AND a."id" = ${appointmentId}
      LIMIT 1
    `);
    return rows[0] ? mapAppointment(rows[0]) : null;
  }
}

export default new PatientAppointmentReadRepository();
