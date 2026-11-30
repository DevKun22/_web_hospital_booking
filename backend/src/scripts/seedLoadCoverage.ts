/**
 * Bổ sung độ phủ trường cho dữ liệu tải: sau khi `seedLoadData` nạp số lượng lớn, mọi cột nghiệp vụ còn để trống đều được điền
 * (hoặc điền theo tỉ lệ thực tế, ví dụ chỉ lịch hủy mới có người hủy) để giao diện web, mobile và dashboard hiện đủ mọi loại dữ liệu.
 *
 * Chạy tự động cuối `seed:load`; chạy riêng trên dữ liệu đã nạp bằng `LOAD_ENRICH_ONLY=true npm run seed:load`
 * (không xóa hay nạp thêm, chỉ điền chỗ trống nên chạy lại nhiều lần vẫn an toàn).
 *
 * Cố ý không điền các cột chỉ sinh khi hệ thống chạy thật: giữ chỗ lịch (holdExpiresAt), khóa chống trùng thanh toán đang hoạt động
 * (activeKey), thông tin phiên và thiết bị, nhật ký chatbot, vì điền giả sẽ làm các tiến trình nền hiểu sai.
 */
import { databaseSchema, prisma } from "../config/prisma.js";

type Helpers = {
  imageUrl: string;
  fileUrl: string;
  rand: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  chance: (p: number) => boolean;
};

const table = (name: string) => `"${databaseSchema}"."${name}"`;
const run = async (label: string, sql: string) => {
  const count = await prisma.$executeRawUnsafe(sql);
  console.log(`  ${label}: ${count}`);
};
/** Chọn ổn định theo mã dòng trong SQL: cùng dòng luôn ra cùng giá trị, dòng khác nhau ra giá trị khác nhau. */
const sqlPick = (key: string, items: readonly string[]) =>
  `(ARRAY[${items.map((item) => `'${item.replaceAll("'", "''")}'`).join(",")}])[1 + abs(hashtext(${key}::text)) % ${items.length}]`;

// ---- Nội dung giới thiệu bác sĩ (đủ mọi trường: tâm niệm, quá trình công tác, hiệp hội, thế mạnh, người duyệt, bản nháp chờ duyệt)
const HOSPITALS = ["Bệnh viện Chợ Rẫy", "Bệnh viện Nhân dân 115", "Bệnh viện Đại học Y Dược TP. Hồ Chí Minh", "Bệnh viện Bình Dân", "Bệnh viện Nhi Đồng 1", "Bệnh viện Từ Dũ", "Bệnh viện Thống Nhất", "Bệnh viện Quận Bình Thạnh"];
const MOTTOS = ["Mang đến niềm thương yêu, nâng niu từng hạnh phúc.", "Lắng nghe người bệnh là bước đầu của điều trị.", "Chẩn đoán đúng, điều trị đủ, đồng hành lâu dài.", "Y đức đặt lên trước, chuyên môn đi cùng.", "Mỗi lần khám là một lần được tin tưởng."];
const MEMBERSHIPS = ["Hội Y học TP. Hồ Chí Minh", "Hội Tim mạch học Việt Nam", "Hội Nội tiết và Đái tháo đường Việt Nam", "Hội Nhi khoa Việt Nam", "Hội Sản Phụ khoa Việt Nam", "Hội Da liễu Việt Nam", "Liên chi hội Lão khoa TP. Hồ Chí Minh", "Hội Tai Mũi Họng Việt Nam", "Hội Thần kinh Việt Nam"];
const ROLES = ["Bác sĩ điều trị", "Bác sĩ nội trú", "Trưởng đơn nguyên", "Phó khoa", "Bác sĩ chuyên khoa"];
const EXPERTISE_BY_KEYWORD: [RegExp, string[]][] = [
  [/tim/i, ["Tăng huyết áp", "Rối loạn nhịp tim", "Bệnh mạch vành", "Suy tim"]],
  [/nhi/i, ["Tiêm chủng", "Dinh dưỡng trẻ em", "Hô hấp trẻ em", "Theo dõi phát triển"]],
  [/da/i, ["Mụn trứng cá", "Viêm da cơ địa", "Dị ứng da", "Nám và tăng sắc tố"]],
  [/sản|phụ/i, ["Theo dõi thai kỳ", "Khám phụ khoa", "Tư vấn kế hoạch hóa gia đình", "Siêu âm sản khoa"]],
  [/nội tiết/i, ["Đái tháo đường", "Rối loạn tuyến giáp", "Béo phì", "Loãng xương"]],
  [/tai|mũi|họng/i, ["Viêm xoang", "Viêm amidan", "Nội soi tai mũi họng", "Ù tai, chóng mặt"]],
  [/thần kinh/i, ["Đau đầu", "Rối loạn giấc ngủ", "Đột quỵ", "Thoái hóa cột sống"]],
  [/tổng quát/i, ["Khám sức khỏe định kỳ", "Tầm soát bệnh mạn tính", "Tư vấn dinh dưỡng", "Bệnh lý hô hấp"]],
];
const GENERIC_EXPERTISE = ["Khám sức khỏe tổng quát", "Tư vấn điều trị", "Theo dõi bệnh mạn tính", "Tầm soát sớm"];

async function enrichDoctors(h: Helpers) {
  const doctors = await prisma.doctorProfile.findMany({
    select: { id: true, title: true, experience: true, bio: true, motto: true, department: { select: { name: true } }, user: { select: { fullName: true } } },
    orderBy: { id: "asc" },
  });
  const now = new Date();
  let updated = 0;
  let drafts = 0;
  for (const [index, doctor] of doctors.entries()) {
    const experience = doctor.experience ?? h.int(5, 25);
    const startYear = now.getUTCFullYear() - experience;
    const expertiseAll = EXPERTISE_BY_KEYWORD.find(([pattern]) => pattern.test(doctor.department.name))?.[1] ?? GENERIC_EXPERTISE;
    const expertise = expertiseAll.slice(0, h.int(3, expertiseAll.length));
    const stops = h.int(2, 4);
    // Quá trình công tác chạy ngược từ nơi đang làm về nơi đầu tiên, các mốc nối nhau không chồng lấn.
    let end = now.getUTCFullYear();
    const career = Array.from({ length: stops }, (_, i) => {
      const last = i === stops - 1;
      const from = last ? startYear : Math.max(startYear, end - h.int(2, Math.max(2, Math.floor(experience / stops))));
      const entry = { period: i === 0 ? `${from} - nay` : `${from} - ${end}`, place: i === 0 ? "Bệnh viện đa khoa DevKunCare" : h.pick(HOSPITALS), role: i === 0 ? `Bác sĩ ${doctor.department.name.toLowerCase()}` : h.pick(ROLES) };
      end = from;
      return entry;
    });
    const title = doctor.title ?? "BS";
    const bio = `${title} ${doctor.user.fullName} có ${experience} năm kinh nghiệm khám và điều trị tại ${doctor.department.name.toLowerCase()}, quan tâm đặc biệt đến ${expertise.slice(0, 2).join(" và ").toLowerCase()}. Bác sĩ luôn dành thời gian giải thích rõ tình trạng sức khỏe và hướng điều trị để người bệnh yên tâm tái khám.`;
    const data: Record<string, unknown> = {
      bio,
      motto: doctor.motto ?? MOTTOS[index % MOTTOS.length],
      careerTimeline: career,
      memberships: Array.from(new Set([h.pick(MEMBERSHIPS), h.pick(MEMBERSHIPS), h.pick(MEMBERSHIPS)])).slice(0, h.int(1, 3)),
      expertise,
      profileReviewerName: "Quản trị DevKunCare",
      profileUpdatedAt: new Date(now.getTime() - h.int(1, 120) * 86_400_000),
    };
    // Khoảng một phần mười có bản nháp chờ duyệt, để dashboard "Duyệt giới thiệu" có dữ liệu thử.
    if (index % 10 === 3) {
      data.profileDraft = { bio: `${bio} (Bản chỉnh sửa chờ duyệt.)`, motto: MOTTOS[(index + 1) % MOTTOS.length], careerTimeline: career, memberships: data.memberships, expertise };
      data.profileDraftAt = new Date(now.getTime() - h.int(0, 5) * 86_400_000);
      drafts += 1;
    }
    await prisma.doctorProfile.update({ where: { id: doctor.id }, data: data as never });
    updated += 1;
  }
  console.log(`  hồ sơ bác sĩ (đủ giới thiệu): ${updated}, bản nháp chờ duyệt: ${drafts}`);
}

async function enrichCatalog(h: Helpers) {
  const banners = await prisma.banner.findMany({ orderBy: { order: "asc" } });
  const now = Date.now();
  for (const [index, banner] of banners.entries()) {
    await prisma.banner.update({
      where: { id: banner.id },
      data: {
        mobileImage: banner.mobileImage ?? banner.image,
        startAt: banner.startAt ?? new Date(now - 30 * 86_400_000),
        endAt: banner.endAt ?? new Date(now + (90 + index * 30) * 86_400_000),
      },
    });
  }
  const faqs = await prisma.fAQ.findMany({ where: { category: null }, orderBy: { order: "asc" } });
  for (const faq of faqs) {
    const text = `${faq.question} ${faq.answer}`.toLowerCase();
    const category = /đặt lịch|hủy|đổi lịch|khung giờ/.test(text) ? "Đặt lịch" : /thanh toán|hóa đơn|vnpay|hoàn tiền|bhyt|bảo hiểm/.test(text) ? "Thanh toán" : /kết quả|đơn thuốc|hồ sơ/.test(text) ? "Hồ sơ y tế" : /mật khẩu|tài khoản|đăng nhập|otp/.test(text) ? "Tài khoản" : "Chung";
    await prisma.fAQ.update({ where: { id: faq.id }, data: { category } });
  }
  await prisma.facility.updateMany({ where: { phone: null }, data: { phone: "028 3812 3456" } });
  const medicines = await prisma.medicine.findMany({ where: { OR: [{ note: null }, { strength: null }] }, select: { id: true, name: true, note: true, strength: true, dosageForm: true } });
  for (const medicine of medicines) {
    const strength = medicine.strength ?? medicine.name.match(/\d+(?:[.,]\d+)?\s?(?:mg|g|%|mcg)/i)?.[0] ?? (medicine.dosageForm ? `Theo nhãn (${medicine.dosageForm.toLowerCase()})` : "Theo nhãn");
    await prisma.medicine.update({ where: { id: medicine.id }, data: { strength, note: medicine.note ?? h.pick(["Bảo quản nơi khô mát, tránh ánh sáng.", "Dùng sau ăn, không dùng cho người dị ứng với thành phần.", "Theo chỉ định của bác sĩ, không tự ý tăng liều."]) } });
  }
  await prisma.package.updateMany({ where: { note: null }, data: { note: "Nhịn ăn 8 giờ trước khi lấy máu; mang theo thẻ BHYT nếu có." } });
  console.log(`  banner ${banners.length}, câu hỏi thường gặp ${faqs.length}, thuốc ${medicines.length}`);
}

async function enrichPeople(h: Helpers) {
  const histories = ["Tăng huyết áp, đang theo dõi", "Viêm dạ dày mạn", "Hen phế quản nhẹ", "Đái tháo đường type 2", "Thoái hóa cột sống", "Chưa ghi nhận bệnh lý nền", "Rối loạn mỡ máu"];
  const families = ["Cha có tiền sử tăng huyết áp", "Mẹ có tiền sử đái tháo đường", "Gia đình chưa ghi nhận bệnh di truyền", "Ông nội có tiền sử đột quỵ", "Anh trai bị hen"];
  const allergies = ["Penicillin", "Hải sản", "Phấn hoa", "Không", "Bụi nhà", "Không"];
  const banks = ["Bệnh viện Quận Bình Thạnh", "Bệnh viện Quận 1", "Bệnh viện Thống Nhất", "Trạm y tế phường 12"];
  await run("hồ sơ người khám", `UPDATE ${table("PatientProfile")} SET
      "medicalHistory" = COALESCE("medicalHistory", ${sqlPick(`"userId"`, histories)}),
      "familyHistory" = COALESCE("familyHistory", ${sqlPick(`"userId"`, families)}),
      "bloodPressure" = COALESCE("bloodPressure", (100 + abs(hashtext("userId"::text)) % 40)::text || '/' || (60 + abs(hashtext("userId"::text)) % 30)::text),
      "allergies" = COALESCE("allergies", ${sqlPick(`"userId"`, allergies)}),
      "healthInsuranceCode" = CASE WHEN "hasBHYT" THEN COALESCE("healthInsuranceCode", 'DN479' || lpad((abs(hashtext("userId"::text)) % 1000000000)::text, 9, '0')) ELSE "healthInsuranceCode" END,
      "registeredHospital" = CASE WHEN "hasBHYT" THEN COALESCE("registeredHospital", ${sqlPick(`"userId"`, banks)}) ELSE "registeredHospital" END
    WHERE "medicalHistory" IS NULL OR "familyHistory" IS NULL OR "bloodPressure" IS NULL OR "allergies" IS NULL OR ("hasBHYT" AND ("healthInsuranceCode" IS NULL OR "registeredHospital" IS NULL))`);
  await run("người thân (đủ trường)", `UPDATE ${table("DependentProfile")} SET
      "phone" = COALESCE("phone", '09' || lpad((abs(hashtext("id"::text)) % 100000000)::text, 8, '0')),
      "email" = COALESCE("email", 'nguoithan.' || substr(replace("id"::text, '-', ''), 1, 10) || '@load.devkuncare.test'),
      "cccd" = COALESCE("cccd", '079' || lpad((abs(hashtext("id"::text)) % 1000000000)::text, 9, '0')),
      "address" = COALESCE("address", (1 + abs(hashtext("id"::text)) % 300)::text || ' đường Lê Lợi, TP. Hồ Chí Minh'),
      "hasBHYT" = true,
      "healthInsuranceCode" = COALESCE("healthInsuranceCode", 'DN479' || lpad((abs(hashtext("id"::text)) % 1000000000)::text, 9, '0')),
      "registeredHospital" = COALESCE("registeredHospital", ${sqlPick(`"id"`, banks)}),
      "allergies" = COALESCE("allergies", ${sqlPick(`"id"`, allergies)}),
      "medicalHistory" = COALESCE("medicalHistory", ${sqlPick(`"id"`, histories)}),
      "familyHistory" = COALESCE("familyHistory", ${sqlPick(`"id"`, families)})
    WHERE "phone" IS NULL OR "email" IS NULL OR "cccd" IS NULL OR "address" IS NULL OR "healthInsuranceCode" IS NULL OR "medicalHistory" IS NULL`);
  await run("thông tin người khám theo lịch", `UPDATE ${table("AppointmentPatientInfo")} i SET
      "address" = COALESCE(i."address", p."address", d."address"),
      "cccd" = COALESCE(i."cccd", p."cccd", d."cccd"),
      "registeredHospital" = COALESCE(i."registeredHospital", p."registeredHospital", d."registeredHospital"),
      "allergies" = COALESCE(i."allergies", p."allergies", d."allergies"),
      "medicalHistory" = COALESCE(i."medicalHistory", p."medicalHistory", d."medicalHistory"),
      "familyHistory" = COALESCE(i."familyHistory", p."familyHistory", d."familyHistory"),
      "healthInsuranceCode" = COALESCE(i."healthInsuranceCode", p."healthInsuranceCode", d."healthInsuranceCode")
    FROM ${table("Appointment")} a
    LEFT JOIN ${table("PatientProfile")} p ON p."userId" = a."patientId"
    LEFT JOIN ${table("DependentProfile")} d ON d."id" = a."dependentProfileId"
    WHERE a."id" = i."appointmentId" AND (i."address" IS NULL OR i."medicalHistory" IS NULL OR i."cccd" IS NULL)`);
  await run("ảnh đại diện người khám", `UPDATE ${table("User")} SET "avatar" = '${h.imageUrl}' WHERE "avatar" IS NULL AND "role" = 'PATIENT'`);
}

async function enrichAppointments() {
  await run("người hủy lịch (người khám)", `UPDATE ${table("Appointment")} SET "cancelledById" = "patientId" WHERE "status" = 'CANCELLED_BY_PATIENT' AND "cancelledById" IS NULL`);
  await run("người hủy lịch (bác sĩ)", `UPDATE ${table("Appointment")} a SET "cancelledById" = d."userId" FROM ${table("DoctorProfile")} d WHERE d."id" = a."doctorId" AND a."status" = 'CANCELLED_BY_DOCTOR' AND a."cancelledById" IS NULL`);
  await run("người hủy lịch (quản trị)", `UPDATE ${table("Appointment")} SET "cancelledById" = (SELECT "id" FROM ${table("User")} WHERE "role" = 'ADMIN' ORDER BY "createdAt" LIMIT 1) WHERE "status" = 'CANCELLED_BY_ADMIN' AND "cancelledById" IS NULL`);
  // Lịch đổi: lịch cũ ghi lý do, lịch mới (cùng người khám, sau đó) trỏ về lịch cũ.
  await run("lịch đã đổi (lý do)", `UPDATE ${table("Appointment")} SET "rescheduledReason" = ${sqlPick(`"id"`, ["Trùng lịch công việc", "Bác sĩ đề nghị đổi giờ", "Cần khám sớm hơn", "Có việc gia đình đột xuất"])}, "rescheduledAt" = COALESCE("rescheduledAt", "appointmentDate" - interval '1 day') WHERE "status" = 'RESCHEDULED' AND "rescheduledReason" IS NULL`);
  await run("lịch mới nối với lịch đã đổi", `WITH pairs AS (
      SELECT DISTINCT ON (r."id") n."id" AS nid, r."id" AS rid, r."appointmentDate" AS d, r."rescheduledReason" AS reason
      FROM ${table("Appointment")} r
      JOIN ${table("Appointment")} n ON n."patientId" = r."patientId" AND n."appointmentDate" > r."appointmentDate" AND n."status" IN ('CONFIRMED', 'PENDING_CONFIRM', 'COMPLETED') AND n."rescheduledFromId" IS NULL
      WHERE r."status" = 'RESCHEDULED'
      ORDER BY r."id", n."appointmentDate")
    UPDATE ${table("Appointment")} a SET "rescheduledFromId" = pairs.rid, "rescheduledAt" = pairs.d - interval '1 day', "rescheduledReason" = pairs.reason FROM pairs WHERE a."id" = pairs.nid`);
  await run("khung giờ gắn với ca làm việc", `UPDATE ${table("DoctorTimeSlot")} s SET "scheduleId" = sc."id" FROM ${table("DoctorSchedule")} sc
    WHERE s."scheduleId" IS NULL AND sc."doctorId" = s."doctorId" AND sc."isActive" AND sc."dayOfWeek" = EXTRACT(DOW FROM s."date")::int AND s."startTime" >= sc."startTime" AND s."endTime" <= sc."endTime"`);
  await run("khung giờ bị khóa (có lý do)", `UPDATE ${table("DoctorTimeSlot")} SET "status" = 'LOCKED', "lockReason" = ${sqlPick(`"id"`, ["Bác sĩ họp chuyên môn", "Bác sĩ nghỉ phép", "Bảo trì phòng khám"])}
    WHERE "status" = 'AVAILABLE' AND "date" > now() + interval '2 days' AND abs(hashtext("id"::text)) % 100 = 0 AND NOT EXISTS (SELECT 1 FROM ${table("Appointment")} a WHERE a."timeSlotId" = ${table("DoctorTimeSlot")}."id")`);
}

async function enrichClinical(h: Helpers) {
  await run("tệp kết quả xét nghiệm", `UPDATE ${table("LabResult")} SET "fileUrl" = '${h.fileUrl}' WHERE "fileUrl" IS NULL AND abs(hashtext("id"::text)) % 10 < 3`);
  await run("tệp kết quả khám (PDF)", `UPDATE ${table("MedicalRecord")} SET "resultPdfUrl" = '${h.fileUrl}' WHERE "resultPdfUrl" IS NULL AND "status" = 'PUBLISHED' AND abs(hashtext("id"::text)) % 10 < 4`);
  await run("ghi chú cấp thuốc ngoài", `UPDATE ${table("PrescriptionItem")} SET "fulfillmentNote" = 'Người khám tự mua ngoài nhà thuốc' WHERE "fulfillmentStatus" = 'OUTSIDE' AND "fulfillmentNote" IS NULL`);
}

async function enrichBilling() {
  await run("hoàn tiền (mã tham chiếu)", `UPDATE ${table("Invoice")} SET "refundReference" = 'RF' || substr(replace("id"::text, '-', ''), 1, 12), "refundRequestId" = 'RQ' || substr(replace("id"::text, '-', ''), 1, 12), "refundAttemptedAt" = COALESCE("refundedAt", "createdAt")
    WHERE "status" = 'REFUNDED' AND "refundReference" IS NULL`);
  await run("ghi chú bảo hiểm", `UPDATE ${table("Invoice")} SET "insuranceNote" = 'Bảo hiểm chi trả ' || "insuranceCoverageRate"::text || '% phần đúng tuyến.' WHERE "insuranceNote" IS NULL AND "insuranceCoverageRate" > 0`);
  await run("giao dịch VNPay (liên kết, khóa, dữ liệu gốc)", `UPDATE ${table("PaymentTransaction")} SET
      "paymentUrl" = COALESCE("paymentUrl", 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=' || "providerOrderId"),
      "idempotencyKey" = COALESCE("idempotencyKey", 'load-' || "id"::text),
      "rawRequest" = COALESCE("rawRequest", jsonb_build_object('vnp_TxnRef', "providerOrderId", 'vnp_Amount', "amount" * 100, 'vnp_Command', 'pay')),
      "rawResponse" = COALESCE("rawResponse", jsonb_build_object('vnp_ResponseCode', CASE WHEN "status"::text = 'SUCCESS' THEN '00' ELSE '24' END, 'vnp_TxnRef', "providerOrderId"))
    WHERE "paymentUrl" IS NULL OR "idempotencyKey" IS NULL OR "rawRequest" IS NULL`);
  await run("hạn hiệu lực thông báo ưu đãi", `UPDATE ${table("Notification")} SET "expiresAt" = "createdAt" + interval '90 days' WHERE "expiresAt" IS NULL AND abs(hashtext("id"::text)) % 5 = 0`);
}

export async function enrichCoverage(helpers: Helpers) {
  console.log("Bổ sung độ phủ trường...");
  await enrichDoctors(helpers);
  await enrichCatalog(helpers);
  await enrichPeople(helpers);
  await enrichAppointments();
  await enrichClinical(helpers);
  await enrichBilling();
  console.log("Đã bổ sung độ phủ trường.");
}
