/**
 * Nạp bộ dữ liệu quy mô vừa và lớn để thử tải và xem giao diện khi có đủ dữ liệu: thêm bác sĩ, người khám và người thân,
 * lịch hẹn ở mọi trạng thái, bệnh án, kết quả xét nghiệm, đơn thuốc, hóa đơn, giao dịch VNPay, đánh giá (sao) của bác sĩ,
 * thông báo, thuốc và ảnh đại diện cho chuyên khoa, gói khám, bác sĩ, bài viết.
 *
 * Chạy sau `npm run seed:clinic`. Chỉ dành cho máy phát triển hoặc môi trường thử: từ chối khi NODE_ENV=production
 * hoặc cơ sở dữ liệu không nằm trên máy này (trừ khi đặt LOAD_SEED_ALLOW_REMOTE=true).
 *
 * Bắt buộc: ALLOW_LOAD_SEED=true và SEED_PASSWORD (>= 12 ký tự, mật khẩu của bác sĩ thêm).
 * Tùy chọn (số lượng): LOAD_PATIENTS (1500), LOAD_EXTRA_DOCTORS (30), LOAD_APPOINTMENTS (12000), LOAD_DAYS_BACK (150),
 * LOAD_SEED (hạt giống ngẫu nhiên, mặc định 20261129), LOAD_IMAGE_URL (ảnh đại diện).
 * Nạp lại: LOAD_SEED_RESET=true xóa phần đã nạp (nhận biết bằng đuôi email @load.devkuncare.test) rồi nạp mới.
 * Chỉ bổ sung trường còn trống trên dữ liệu đã nạp: LOAD_ENRICH_ONLY=true (xem seedLoadCoverage.ts), LOAD_FILE_URL (tệp mẫu PDF).
 */
import { randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { hashPassword } from "../utils/password.js";
import { buildTimeSlots } from "../utils/time.js";
import { enrichCoverage } from "./seedLoadCoverage.js";

const DOMAIN = "load.devkuncare.test";
const IMAGE_URL =
  process.env.LOAD_IMAGE_URL?.trim() || "https://aeonmall-review-rikkei.cdn.vccloud.vn/public/wp/16/editors/zgvb65D6W8syYydGI8ZeRDuzYb5DlwiqIUgUpHQi.jpg";
const FILE_URL = process.env.LOAD_FILE_URL?.trim() || "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";
const ENRICH_ONLY = process.env.LOAD_ENRICH_ONLY === "true";
const num = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
};
const PATIENTS = num("LOAD_PATIENTS", 1500);
const EXTRA_DOCTORS = num("LOAD_EXTRA_DOCTORS", 30);
const APPOINTMENTS = num("LOAD_APPOINTMENTS", 12000);
const DAYS_BACK = num("LOAD_DAYS_BACK", 150);
const DAYS_AHEAD = 14;

// Số ngẫu nhiên có hạt giống: chạy lại cho cùng bộ dữ liệu.
let state = num("LOAD_SEED", 20261129) >>> 0;
const rand = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
const chance = (p: number) => rand() < p;
const weighted = <T>(entries: readonly (readonly [T, number])[]): T => {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rand() * total;
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries[entries.length - 1][0];
};

const DAY_MS = 86_400_000;
const startOfTodayUtc = () => new Date(`${new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
const at = (date: Date, time: string) => {
  const [h, m] = time.split(":").map(Number);
  return new Date(date.getTime() + (h * 60 + m - 420) * 60_000);
};
const ymd = (date: Date) => date.toISOString().slice(0, 10).replaceAll("-", "");
const code = (prefix: string, date: Date, seq: number, digits = 6) => `${prefix}${ymd(date)}${String(seq).padStart(digits, "0")}`;

async function insert<T>(label: string, rows: T[], write: (batch: T[]) => Promise<unknown>, size = 2000) {
  for (let index = 0; index < rows.length; index += size) await write(rows.slice(index, index + size));
  console.log(`  ${label}: ${rows.length}`);
}

const LAST = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const MIDDLE_M = ["Văn", "Minh", "Quốc", "Đức", "Hữu", "Thanh", "Gia", "Anh", "Công", "Xuân"];
const MIDDLE_F = ["Thị", "Ngọc", "Thu", "Kim", "Bích", "Hồng", "Mai", "Phương", "Thùy", "Diệu"];
const FIRST_M = ["Hùng", "Nam", "Khôi", "Bảo", "Dũng", "Long", "Tuấn", "Phúc", "Đạt", "Hiếu", "Khang", "Sơn", "Quân", "Thịnh", "Trung"];
const FIRST_F = ["Lan", "Hà", "Linh", "Ngọc", "Trang", "Thảo", "Vy", "Hạnh", "Nhi", "Yến", "Chi", "My", "Oanh", "Phượng", "Quyên"];
const personName = (gender: "MALE" | "FEMALE") =>
  gender === "MALE" ? `${pick(LAST)} ${pick(MIDDLE_M)} ${pick(FIRST_M)}` : `${pick(LAST)} ${pick(MIDDLE_F)} ${pick(FIRST_F)}`;
const slugify = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const phone = (n: number) => `09${String(10_000_000 + n).slice(-8)}`;

const SYMPTOMS = ["Ho kéo dài, đau họng", "Đau đầu, chóng mặt", "Đau thượng vị, đầy bụng", "Đau lưng, tê chân", "Mệt mỏi, khó ngủ", "Sốt cao, ớn lạnh", "Nổi mẩn, ngứa da", "Hồi hộp, tức ngực", "Đau khớp gối", "Khám sức khỏe định kỳ"];
const DIAGNOSES = ["Viêm họng cấp", "Rối loạn tiền đình nhẹ", "Viêm dạ dày", "Thoái hóa cột sống thắt lưng", "Rối loạn giấc ngủ", "Nhiễm siêu vi", "Viêm da cơ địa", "Tăng huyết áp độ 1", "Thoái hóa khớp gối", "Sức khỏe bình thường"];
const TREATMENTS = ["Dùng thuốc theo đơn, nghỉ ngơi, uống đủ nước", "Điều chỉnh sinh hoạt, tái khám sau 2 tuần", "Vật lý trị liệu kết hợp dùng thuốc", "Theo dõi tại nhà, tái khám nếu triệu chứng nặng hơn", "Ăn nhạt, hạn chế rượu bia, tập thể dục đều"];
const LABS: [string, string, string, string][] = [
  ["Glucose máu lúc đói", "5.2", "mmol/L", "3.9 - 6.4"], ["Cholesterol toàn phần", "4.9", "mmol/L", "< 5.2"], ["Công thức máu: bạch cầu", "7.1", "G/L", "4.0 - 10.0"],
  ["Creatinin", "82", "µmol/L", "62 - 115"], ["AST (SGOT)", "28", "U/L", "< 40"], ["ALT (SGPT)", "31", "U/L", "< 41"], ["Acid uric", "340", "µmol/L", "208 - 428"],
];
const COMMENTS: Record<number, string[]> = {
  5: ["Bác sĩ khám kỹ, giải thích dễ hiểu, mình rất yên tâm.", "Đặt lịch nhanh, đến đúng giờ là được khám, nhân viên nhiệt tình.", "Bác sĩ tận tâm, kê đơn rõ ràng, sẽ quay lại tái khám.", "Cơ sở sạch sẽ, thanh toán thuận tiện."],
  4: ["Khám tốt, chỉ hơi chờ lâu một chút.", "Bác sĩ nhiệt tình, cơ sở gọn gàng.", "Quy trình rõ ràng, thanh toán dễ dàng."],
  3: ["Bình thường, thời gian chờ hơi lâu.", "Bác sĩ ổn nhưng phần hướng dẫn thanh toán chưa rõ."],
  2: ["Chờ lâu hơn giờ hẹn, mong cải thiện.", "Chưa hài lòng về thời gian khám."],
  1: ["Trải nghiệm chưa tốt, hy vọng cơ sở cải thiện."],
};
const TITLES = ["BS.CKI", "BS.CKII", "ThS.BS", "TS.BS", "BS"];

async function guard() {
  if (process.env.ALLOW_LOAD_SEED !== "true") throw new Error("Đặt ALLOW_LOAD_SEED=true để nạp dữ liệu tải.");
  if (process.env.NODE_ENV === "production") throw new Error("Không nạp dữ liệu tải vào production.");
  const url = process.env.DATABASE_URL ?? "";
  const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  if (!local && process.env.LOAD_SEED_ALLOW_REMOTE !== "true") throw new Error("Cơ sở dữ liệu không nằm trên máy này; đặt LOAD_SEED_ALLOW_REMOTE=true nếu chắc chắn đây là môi trường thử.");
  if (!ENRICH_ONLY && (process.env.SEED_PASSWORD ?? "").length < 12) throw new Error("Đặt SEED_PASSWORD (tối thiểu 12 ký tự).");
}

async function resetLoadData() {
  const today = startOfTodayUtc();
  const mine = { OR: [{ patientEmail: { endsWith: `@${DOMAIN}` } }] };
  await prisma.appointment.deleteMany({ where: mine });
  await prisma.doctorTimeSlot.deleteMany({ where: { date: { lt: today }, appointment: null } });
  await prisma.doctorTimeSlot.updateMany({ where: { status: "BOOKED", appointment: null }, data: { status: "AVAILABLE" } });
  await prisma.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } });
  // Sổ kho chỉ thêm dòng (không xóa được), nên thuốc LD-* và lô nhập của chúng được giữ lại; lần nạp sau dùng lại.
  console.log("Đã xóa phần dữ liệu tải cũ.");
}

async function main() {
  await guard();
  if (ENRICH_ONLY) {
    await enrichCoverage({ imageUrl: IMAGE_URL, fileUrl: FILE_URL, rand, int, pick, chance });
    return;
  }
  if (process.env.LOAD_SEED_RESET === "true") await resetLoadData();
  else if (await prisma.user.count({ where: { email: { endsWith: `@${DOMAIN}` } } })) {
    throw new Error("Dữ liệu tải đã có. Đặt LOAD_SEED_RESET=true để xóa và nạp lại.");
  }

  const [departments, packages, facilities, medicines0, admin, pharmacist] = await Promise.all([
    prisma.department.findMany({ where: { isActive: true } }),
    prisma.package.findMany({ where: { isActive: true } }),
    prisma.facility.findMany({ where: { isActive: true } }),
    prisma.medicine.findMany({ where: { isActive: true } }),
    prisma.user.findFirst({ where: { role: "ADMIN" } }),
    prisma.user.findFirst({ where: { role: "PHARMACIST" } }),
  ]);
  if (!departments.length || !facilities.length || !admin) throw new Error("Chưa có dữ liệu nền: chạy `npm run seed:clinic` trước.");
  const today = startOfTodayUtc();
  const password = await hashPassword(process.env.SEED_PASSWORD!);
  console.log("Nạp dữ liệu tải...");

  // 1. Ảnh đại diện
  const images = await Promise.all([
    prisma.department.updateMany({ where: { image: null }, data: { image: IMAGE_URL } }),
    prisma.package.updateMany({ where: { image: null }, data: { image: IMAGE_URL } }),
    prisma.article.updateMany({ where: { coverImage: null }, data: { coverImage: IMAGE_URL } }),
    prisma.user.updateMany({ where: { role: "DOCTOR", avatar: null }, data: { avatar: IMAGE_URL } }),
  ]);
  console.log(`  ảnh: chuyên khoa ${images[0].count}, gói ${images[1].count}, bài viết ${images[2].count}, bác sĩ ${images[3].count}`);

  // 2. Thêm thuốc (kèm lô nhập kho)
  const MED_NAMES: [string, string, string, string][] = [
    ["Paracetamol 500 mg", "Paracetamol", "viên", "Viên nén"], ["Ibuprofen 400 mg", "Ibuprofen", "viên", "Viên nén"], ["Amoxicillin 500 mg", "Amoxicillin", "viên", "Viên nang"],
    ["Cetirizin 10 mg", "Cetirizin", "viên", "Viên nén"], ["Omeprazol 20 mg", "Omeprazol", "viên", "Viên nang"], ["Metformin 850 mg", "Metformin", "viên", "Viên nén"],
    ["Amlodipin 5 mg", "Amlodipin", "viên", "Viên nén"], ["Atorvastatin 20 mg", "Atorvastatin", "viên", "Viên nén"], ["Loratadin 10 mg", "Loratadin", "viên", "Viên nén"],
    ["Vitamin C 500 mg", "Acid ascorbic", "viên", "Viên sủi"], ["Oresol", "Điện giải", "gói", "Bột pha"], ["Salbutamol 2 mg", "Salbutamol", "viên", "Viên nén"],
    ["Azithromycin 250 mg", "Azithromycin", "viên", "Viên nang"], ["Cefuroxim 500 mg", "Cefuroxim", "viên", "Viên nén"], ["Diclofenac 50 mg", "Diclofenac", "viên", "Viên nén"],
    ["Domperidon 10 mg", "Domperidon", "viên", "Viên nén"], ["Lansoprazol 30 mg", "Lansoprazol", "viên", "Viên nang"], ["Gliclazid 60 mg", "Gliclazid", "viên", "Viên nén"],
    ["Losartan 50 mg", "Losartan", "viên", "Viên nén"], ["Bisoprolol 5 mg", "Bisoprolol", "viên", "Viên nén"], ["Acetylcystein 200 mg", "Acetylcystein", "gói", "Bột pha"],
    ["Natri clorid 0,9%", "Natri clorid", "chai", "Dung dịch"], ["Povidon iod 10%", "Povidon iod", "chai", "Dung dịch"], ["Kẽm gluconat 70 mg", "Kẽm", "viên", "Viên nén"],
    ["Sắt fumarat", "Sắt", "viên", "Viên nén"], ["Canxi D3", "Canxi, vitamin D3", "viên", "Viên nén"], ["Prednisolon 5 mg", "Prednisolon", "viên", "Viên nén"],
    ["Metronidazol 250 mg", "Metronidazol", "viên", "Viên nén"], ["Ciprofloxacin 500 mg", "Ciprofloxacin", "viên", "Viên nén"], ["Hydrocortison 1% kem", "Hydrocortison", "tuýp", "Kem bôi"],
    ["Clotrimazol 1% kem", "Clotrimazol", "tuýp", "Kem bôi"], ["Nước muối nhỏ mắt", "Natri clorid", "lọ", "Nhỏ mắt"], ["Berberin 100 mg", "Berberin", "viên", "Viên nén"],
    ["Simethicon 40 mg", "Simethicon", "viên", "Viên nhai"], ["Alpha chymotrypsin", "Alpha chymotrypsin", "viên", "Viên nén"],
  ];
  const haveCodes = new Set(medicines0.map((m) => m.code));
  const newMeds = MED_NAMES.map(([name, ingredient, unit, form], index) => ({
    id: randomUUID(), code: `LD-${String(index + 1).padStart(3, "0")}`, name, activeIngredient: ingredient, dosageForm: form, unit,
    unitPrice: int(2, 60) * 1000, minStock: 100, stockQuantity: 0,
  })).filter((med) => !haveCodes.has(med.code));
  const batches = newMeds.map((med, index) => {
    const quantity = index % 9 === 0 ? int(20, 80) : int(400, 3000);
    med.stockQuantity = quantity;
    return { med, batch: { id: randomUUID(), medicineId: med.id, batchNumber: `LD${String(index + 1).padStart(3, "0")}A`, expiryDate: addDays(today, int(60, 700)), receivedQuantity: quantity, quantity } };
  });
  await insert("thuốc", newMeds, (rows) => prisma.medicine.createMany({ data: rows }));
  await insert("lô thuốc", batches.map((b) => b.batch), (rows) => prisma.stockBatch.createMany({ data: rows }));
  await insert("phiếu nhập kho", batches.map(({ med, batch }) => ({ medicineId: med.id, batchId: batch.id, type: "RECEIPT" as const, quantity: batch.receivedQuantity, balanceAfter: batch.receivedQuantity, reason: "Nhập kho dữ liệu tải", actorId: admin.id })), (rows) => prisma.stockMovement.createMany({ data: rows }));
  const medicines = [...medicines0, ...newMeds.map((m) => ({ id: m.id, name: m.name, unit: m.unit, unitPrice: m.unitPrice }))];

  // 3. Bác sĩ thêm (lịch làm việc cố định hai buổi, thứ 2 đến thứ 7)
  const doctorUsers = Array.from({ length: EXTRA_DOCTORS }, (_, index) => {
    const gender = chance(0.5) ? "MALE" : "FEMALE";
    return { id: randomUUID(), fullName: personName(gender), email: `doctor${String(index + 1).padStart(3, "0")}@${DOMAIN}`, phone: phone(500_000 + index), role: "DOCTOR" as const, password, isActive: true, isEmailVerified: true, avatar: IMAGE_URL };
  });
  // Địa chỉ trang bác sĩ là tên không dấu; chỉ thêm số thứ tự khi trùng với bác sĩ đã có.
  const takenSlugs = new Set((await prisma.doctorProfile.findMany({ select: { slug: true } })).map((doctor) => doctor.slug));
  const doctorSlug = (fullName: string, index: number) => {
    const base = slugify(fullName);
    const slug = takenSlugs.has(base) ? `${base}-${index + 1}` : base;
    takenSlugs.add(slug);
    return slug;
  };
  const newDoctors = doctorUsers.map((user, index) => {
    const department = departments[index % departments.length];
    const title = pick(TITLES);
    const experience = int(4, 28);
    return {
      id: randomUUID(), userId: user.id, slug: doctorSlug(user.fullName, index), departmentId: department.id, title,
      specialization: department.name.replace(/^Khoa /, ""), experience, consultationFee: int(15, 45) * 10_000,
      bio: `${title} ${user.fullName} có ${experience} năm kinh nghiệm tại ${department.name.toLowerCase()}.`, isAvailable: true,
      facilityId: facilities[index % facilities.length].id,
    };
  });
  await insert("tài khoản bác sĩ", doctorUsers, (rows) => prisma.user.createMany({ data: rows }));
  await insert("hồ sơ bác sĩ", newDoctors.map(({ facilityId: _f, ...rest }) => rest), (rows) => prisma.doctorProfile.createMany({ data: rows }));
  const ranges = [{ startTime: "08:00", endTime: "11:30" }, { startTime: "13:30", endTime: "16:30" }];
  await insert("lịch làm việc", newDoctors.flatMap((d) => [1, 2, 3, 4, 5, 6].flatMap((dayOfWeek) => ranges.map((r) => ({ doctorId: d.id, facilityId: d.facilityId, dayOfWeek, ...r, slotDuration: 30, isActive: true })))), (rows) => prisma.doctorSchedule.createMany({ data: rows }));

  // Khung giờ 14 ngày tới cho bác sĩ thêm
  const futureSlots: { doctorId: string; facilityId: string; date: Date; startTime: string; endTime: string }[] = [];
  for (const d of newDoctors) {
    for (let offset = 0; offset < DAYS_AHEAD; offset += 1) {
      const date = addDays(today, offset);
      if (date.getUTCDay() === 0) continue;
      for (const r of ranges) for (const s of buildTimeSlots(r.startTime, r.endTime, 30)) futureSlots.push({ doctorId: d.id, facilityId: d.facilityId, date, startTime: s.startTime, endTime: s.endTime });
    }
  }
  await insert("khung giờ (bác sĩ thêm)", futureSlots, (rows) => prisma.doctorTimeSlot.createMany({ data: rows, skipDuplicates: true }));

  // Danh sách bác sĩ chung (cũ và mới): mỗi người có độ nổi tiếng (nhiều lịch) và chất lượng (sao trung bình) khác nhau
  const allDoctors = await prisma.doctorProfile.findMany({ where: { isAvailable: true }, include: { schedules: { where: { isActive: true } } } });
  const traits = new Map(allDoctors.map((d) => [d.id, { weight: 0.3 + rand() * 2.2, quality: 2.9 + rand() * 2.05 }]));
  const doctorEntries = allDoctors.map((d) => [d, traits.get(d.id)!.weight] as const);

  // 4. Người khám, hồ sơ, người thân
  const patients = Array.from({ length: PATIENTS }, (_, index) => {
    const gender = chance(0.5) ? "MALE" as const : "FEMALE" as const;
    return { id: randomUUID(), fullName: personName(gender), gender, email: `bn${String(index + 1).padStart(5, "0")}@${DOMAIN}`, phone: phone(index), bhyt: chance(0.4), dob: new Date(Date.UTC(int(1950, 2008), int(0, 11), int(1, 28))) };
  });
  await insert("người khám", patients.map((p) => ({ id: p.id, fullName: p.fullName, email: p.email, phone: p.phone, role: "PATIENT" as const, isEmailVerified: true, isActive: true, termsAcceptedAt: addDays(today, -int(1, DAYS_BACK)), termsVersion: "v1" })), (rows) => prisma.user.createMany({ data: rows }));
  await insert("hồ sơ người khám", patients.map((p, index) => ({
    userId: p.id, dateOfBirth: p.dob, gender: p.gender, cccd: `079${String(1_000_000_000 + index).slice(-9)}`, address: `${int(1, 300)} đường ${pick(["Lê Lợi", "Trần Hưng Đạo", "Nguyễn Huệ", "Hai Bà Trưng", "Điện Biên Phủ"])}, TP. Hồ Chí Minh`,
    hasBHYT: p.bhyt, healthInsuranceCode: p.bhyt ? `DN479${String(100_000_000 + index).slice(-9)}` : null, registeredHospital: p.bhyt ? "Bệnh viện Quận Bình Thạnh" : null,
    bloodType: pick(["A", "B", "O", "AB"]), height: int(150, 185), weight: int(45, 90), allergies: chance(0.15) ? pick(["Penicillin", "Hải sản", "Phấn hoa"]) : null,
    healthConsentAt: addDays(today, -int(1, DAYS_BACK)), healthConsentVersion: "v1",
  })), (rows) => prisma.patientProfile.createMany({ data: rows }));
  const dependents: { id: string; ownerId: string; fullName: string; gender: "MALE" | "FEMALE"; dob: Date }[] = [];
  for (const p of patients) {
    const count = chance(0.3) ? int(1, 2) : 0;
    for (let i = 0; i < count; i += 1) {
      const gender = chance(0.5) ? "MALE" as const : "FEMALE" as const;
      dependents.push({ id: randomUUID(), ownerId: p.id, fullName: personName(gender), gender, dob: new Date(Date.UTC(int(1940, 2020), int(0, 11), int(1, 28))) });
    }
  }
  await insert("người thân", dependents, (rows) => prisma.dependentProfile.createMany({ data: rows.map((d) => ({ id: d.id, ownerId: d.ownerId, fullName: d.fullName, relationship: weighted([["CHILD", 4], ["PARENT", 3], ["SPOUSE", 2], ["SIBLING", 1]] as const), gender: d.gender, dateOfBirth: d.dob, isActive: true })) }));
  const dependentsByOwner = new Map<string, typeof dependents>();
  for (const d of dependents) dependentsByOwner.set(d.ownerId, [...(dependentsByOwner.get(d.ownerId) ?? []), d]);

  // 5. Lịch hẹn: quá khứ dùng khung giờ tự tạo, tương lai dùng khung giờ trống sẵn có
  const upcomingTarget = Math.round(APPOINTMENTS * 0.14);
  const pastTarget = APPOINTMENTS - upcomingTarget;
  type Plan = { id: string; seq: number; doctorId: string; departmentId: string; facilityId: string | null; date: Date; startTime: string; endTime: string; status: string; timeSlotId: string | null };
  const plans: Plan[] = [];
  const pastSlots: { id: string; doctorId: string; facilityId: string | null; date: Date; startTime: string; endTime: string; status: "BOOKED" }[] = [];
  const used = new Set<string>();
  // Khung giờ quá khứ đã có sẵn (do lần nạp trước hoặc ngày đã qua) thì tránh, vì (bác sĩ, ngày, giờ) là duy nhất.
  for (const slot of await prisma.doctorTimeSlot.findMany({ where: { date: { lt: today } }, select: { doctorId: true, date: true, startTime: true } })) used.add(`${slot.doctorId}|${ymd(slot.date)}|${slot.startTime}`);
  let attempts = 0;
  while (plans.length < pastTarget && attempts < pastTarget * 40) {
    attempts += 1;
    const doctor = weighted(doctorEntries);
    const date = addDays(today, -int(1, DAYS_BACK));
    const schedule = doctor.schedules.filter((s) => s.dayOfWeek === date.getUTCDay());
    if (!schedule.length) continue;
    const range = pick(schedule);
    const slot = pick(buildTimeSlots(range.startTime, range.endTime, range.slotDuration));
    const key = `${doctor.id}|${ymd(date)}|${slot.startTime}`;
    if (used.has(key)) continue;
    used.add(key);
    const status = weighted([["COMPLETED", 74], ["CANCELLED_BY_PATIENT", 9], ["CANCELLED_BY_DOCTOR", 2], ["CANCELLED_BY_ADMIN", 2], ["NO_SHOW", 5], ["RESCHEDULED", 3]] as const);
    const bookedSlot = status === "COMPLETED" || status === "NO_SHOW";
    const slotId = bookedSlot ? randomUUID() : null;
    if (slotId) pastSlots.push({ id: slotId, doctorId: doctor.id, facilityId: range.facilityId, date, startTime: slot.startTime, endTime: slot.endTime, status: "BOOKED" });
    plans.push({ id: randomUUID(), seq: plans.length + 1, doctorId: doctor.id, departmentId: doctor.departmentId, facilityId: range.facilityId, date, startTime: slot.startTime, endTime: slot.endTime, status, timeSlotId: slotId });
  }
  const free = await prisma.doctorTimeSlot.findMany({ where: { status: "AVAILABLE", date: { gte: addDays(today, 1) }, appointment: null }, select: { id: true, doctorId: true, facilityId: true, date: true, startTime: true, endTime: true } });
  for (let i = free.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [free[i], free[j]] = [free[j], free[i]];
  }
  const departmentOf = new Map(allDoctors.map((d) => [d.id, d.departmentId]));
  const futurePicked = free.slice(0, upcomingTarget);
  const futureBookedIds: string[] = [];
  for (const slot of futurePicked) {
    const status = weighted([["CONFIRMED", 55], ["PENDING_CONFIRM", 35], ["CANCELLED_BY_PATIENT", 10]] as const);
    // Lịch đã hủy trả lại khung giờ, không giữ chỗ.
    if (status !== "CANCELLED_BY_PATIENT") futureBookedIds.push(slot.id);
    plans.push({ id: randomUUID(), seq: plans.length + 1, doctorId: slot.doctorId, departmentId: departmentOf.get(slot.doctorId)!, facilityId: slot.facilityId, date: slot.date, startTime: slot.startTime, endTime: slot.endTime, status, timeSlotId: status === "CANCELLED_BY_PATIENT" ? null : slot.id });
  }
  await insert("khung giờ quá khứ", pastSlots, (rows) => prisma.doctorTimeSlot.createMany({ data: rows, skipDuplicates: true }));
  await prisma.doctorTimeSlot.updateMany({ where: { id: { in: futureBookedIds } }, data: { status: "BOOKED" } });

  const doctorById = new Map(allDoctors.map((d) => [d.id, d]));
  const packagesByDept = new Map<string, typeof packages>();
  for (const pack of packages) if (pack.departmentId) packagesByDept.set(pack.departmentId, [...(packagesByDept.get(pack.departmentId) ?? []), pack]);

  const apptRows: Record<string, unknown>[] = [];
  const infoRows: Record<string, unknown>[] = [];
  const recordRows: Record<string, unknown>[] = [];
  const labRows: Record<string, unknown>[] = [];
  const rxRows: Record<string, unknown>[] = [];
  const rxItemRows: Record<string, unknown>[] = [];
  const invoiceRows: Record<string, unknown>[] = [];
  const invoiceItemRows: Record<string, unknown>[] = [];
  const paymentRows: Record<string, unknown>[] = [];
  const reviewRows: Record<string, unknown>[] = [];
  const noteRows: Record<string, unknown>[] = [];
  const counters = { record: 0, rx: 0, inv: 0, pay: 0 };

  for (const plan of plans) {
    const patient = pick(patients);
    const dependent = chance(0.15) ? pick(dependentsByOwner.get(patient.id) ?? [undefined as never]) : undefined;
    const doctor = doctorById.get(plan.doctorId)!;
    const pack = chance(0.35) ? pick(packagesByDept.get(plan.departmentId) ?? [undefined as never]) : undefined;
    const base = pack ? pack.basePrice : doctor.consultationFee;
    const serviceFee = pack ? pack.serviceFee : 0;
    const bhyt = patient.bhyt && chance(0.5) ? Math.round(base * 0.15) : 0;
    const finalAmount = base + serviceFee - bhyt;
    const createdAt = addDays(plan.date, -int(1, 7));
    const done = plan.status === "COMPLETED";
    const cancelled = plan.status.startsWith("CANCELLED");
    const ownerName = dependent ? dependent.fullName : patient.fullName;
    apptRows.push({
      id: plan.id, bookingCode: code("BK", plan.date, plan.seq), appointmentDate: plan.date, startTime: plan.startTime, endTime: plan.endTime, status: plan.status,
      reason: pick(SYMPTOMS), patientName: ownerName, patientPhone: patient.phone, patientEmail: patient.email, estimatedPrice: base, serviceFee, bhytDiscount: bhyt, finalAmount,
      patientId: patient.id, dependentProfileId: dependent?.id ?? null, facilityId: plan.facilityId, doctorId: plan.doctorId, departmentId: plan.departmentId, packageId: pack?.id ?? null, timeSlotId: plan.timeSlotId,
      confirmedAt: plan.status === "PENDING_CONFIRM" ? null : createdAt, completedAt: done ? at(plan.date, plan.endTime) : null,
      cancelledAt: cancelled ? addDays(plan.date, -1) : null, cancelledByRole: plan.status === "CANCELLED_BY_PATIENT" ? "PATIENT" : plan.status === "CANCELLED_BY_DOCTOR" ? "DOCTOR" : plan.status === "CANCELLED_BY_ADMIN" ? "ADMIN" : null,
      cancelledReason: cancelled ? pick(["Bận việc đột xuất", "Đã đổi lịch", "Sức khỏe đã ổn hơn"]) : null, createdAt,
    });
    infoRows.push({ appointmentId: plan.id, gender: dependent?.gender ?? patient.gender, dateOfBirth: dependent?.dob ?? patient.dob, hasBHYT: patient.bhyt, healthInsuranceCode: patient.bhyt ? "DN4790000000000" : null, healthConsentAt: createdAt, healthConsentVersion: "v1" });

    if (plan.status === "CONFIRMED" || plan.status === "PENDING_CONFIRM") {
      noteRows.push({ userId: patient.id, type: plan.status === "CONFIRMED" ? "APPOINTMENT_CONFIRMED" : "APPOINTMENT_CREATED", title: plan.status === "CONFIRMED" ? "Lịch khám đã được xác nhận" : "Đã nhận yêu cầu đặt lịch", body: `Lịch ${plan.startTime} ngày ${plan.date.toISOString().slice(0, 10)} với ${doctor.title ?? "bác sĩ"}.`, entityType: "APPOINTMENT", entityId: plan.id, dedupeKey: `load:${plan.id}:created`, publishedAt: createdAt, readAt: chance(0.4) ? addDays(createdAt, 1) : null, createdAt });
      continue;
    }
    if (cancelled) {
      noteRows.push({ userId: patient.id, type: "APPOINTMENT_CANCELLED", title: "Lịch khám đã hủy", body: "Lịch khám của bạn đã được hủy.", entityType: "APPOINTMENT", entityId: plan.id, dedupeKey: `load:${plan.id}:cancelled`, publishedAt: addDays(plan.date, -1), readAt: chance(0.7) ? plan.date : null, createdAt: addDays(plan.date, -1) });
      if (plan.status === "CANCELLED_BY_PATIENT" && pack && chance(0.3)) {
        counters.inv += 1;
        const invId = randomUUID();
        invoiceRows.push({ id: invId, invoiceCode: code("INV", plan.date, counters.inv), barcode: code("BC", plan.date, counters.inv, 9), appointmentId: plan.id, patientId: patient.id, totalAmount: base + serviceFee, bhytDiscount: bhyt, finalAmount, status: "REFUNDED", paymentMethod: "VNPAY", paymentReference: `VNP${plan.seq}`, paidAt: createdAt, refundReason: "Hủy lịch, hoàn tiền", refundedAt: addDays(plan.date, -1), refundedAmount: finalAmount, createdAt });
        invoiceItemRows.push({ invoiceId: invId, type: "PACKAGE", description: pack.name, quantity: 1, unitPrice: base, amount: base, sortOrder: 0 });
      }
      continue;
    }
    if (!done) continue;

    // Đã khám: bệnh án, xét nghiệm, đơn thuốc, hóa đơn, đánh giá, thông báo
    counters.record += 1;
    const recordId = randomUUID();
    const diagnosisIndex = int(0, DIAGNOSES.length - 1);
    const published = chance(0.9);
    const finishedAt = at(plan.date, plan.endTime);
    recordRows.push({ id: recordId, recordCode: code("MR", plan.date, counters.record), appointmentId: plan.id, patientId: patient.id, doctorId: plan.doctorId, symptoms: SYMPTOMS[diagnosisIndex], diagnosis: DIAGNOSES[diagnosisIndex], treatment: pick(TREATMENTS), doctorNotes: chance(0.5) ? "Dặn tái khám nếu có dấu hiệu bất thường." : null, status: published ? "PUBLISHED" : "DRAFT", publishedAt: published ? finishedAt : null, createdAt: finishedAt });
    if (chance(0.35)) for (const lab of Array.from({ length: int(1, 3) }, () => pick(LABS))) labRows.push({ medicalRecordId: recordId, testName: lab[0], resultValue: lab[1], unit: lab[2], referenceRange: lab[3], conclusion: "Trong giới hạn bình thường", createdAt: finishedAt });
    if (chance(0.55)) {
      counters.rx += 1;
      const rxId = randomUUID();
      const state = weighted([["ISSUED", 92], ["CANCELLED", 4], ["DRAFT", 4]] as const);
      const dispensed = state === "ISSUED" && chance(0.4);
      rxRows.push({ id: rxId, prescriptionCode: code("PR", plan.date, counters.rx), medicalRecordId: recordId, appointmentId: plan.id, patientId: patient.id, doctorId: plan.doctorId, status: state, note: chance(0.3) ? "Uống sau ăn" : null, dispenseStatus: dispensed ? "DISPENSED" : "NOT_DISPENSED", dispensedAt: dispensed ? finishedAt : null, dispensedById: dispensed ? (pharmacist?.id ?? null) : null, dispenseNote: dispensed ? "Người khám tự mua ngoài" : null, issuedAt: state === "ISSUED" ? finishedAt : null, cancelledAt: state === "CANCELLED" ? finishedAt : null, createdAt: finishedAt });
      Array.from({ length: int(1, 4) }).forEach((_, order) => {
        const med = pick(medicines);
        rxItemRows.push({ prescriptionId: rxId, medicineId: med.id, medicineName: med.name, dosage: pick(["1 viên", "2 viên", "1 gói"]), frequency: pick(["2 lần/ngày", "3 lần/ngày", "1 lần/ngày"]), duration: pick(["3 ngày", "5 ngày", "7 ngày", "14 ngày"]), quantity: int(6, 30), unit: med.unit, instruction: "Uống sau ăn", sortOrder: order, dispensedQuantity: 0, fulfillmentStatus: dispensed ? "OUTSIDE" : "PENDING" });
      });
      if (state === "ISSUED") noteRows.push({ userId: patient.id, type: "PRESCRIPTION_ISSUED", title: "Đơn thuốc đã sẵn sàng", body: "Bác sĩ đã kê đơn thuốc cho lần khám của bạn.", entityType: "PRESCRIPTION", entityId: rxId, dedupeKey: `load:${plan.id}:rx`, publishedAt: finishedAt, readAt: chance(0.6) ? addDays(finishedAt, 1) : null, createdAt: finishedAt });
    }
    counters.inv += 1;
    const invId = randomUUID();
    const status = weighted([["PAID", 84], ["UNPAID", 13], ["CANCELLED", 3]] as const);
    const method = weighted([["VNPAY", 40], ["CASH", 30], ["CARD", 15], ["BANK_TRANSFER", 15]] as const);
    invoiceRows.push({ id: invId, invoiceCode: code("INV", plan.date, counters.inv), barcode: code("BC", plan.date, counters.inv, 9), appointmentId: plan.id, patientId: patient.id, totalAmount: base + serviceFee, bhytDiscount: bhyt, finalAmount, insuranceEligibleAmount: bhyt ? base : 0, insuranceCoverageRate: bhyt ? 15 : 0, insuranceRouteType: bhyt ? "RIGHT_ROUTE" : null, status, paymentMethod: status === "PAID" ? method : null, paymentReference: status === "PAID" ? `REF${plan.seq}` : null, paidAt: status === "PAID" ? finishedAt : null, createdAt: finishedAt });
    invoiceItemRows.push({ invoiceId: invId, type: pack ? "PACKAGE" : "CONSULTATION", description: pack ? pack.name : "Phí khám", quantity: 1, unitPrice: base, amount: base, sortOrder: 0 });
    if (serviceFee) invoiceItemRows.push({ invoiceId: invId, type: "SERVICE_FEE", description: "Phí dịch vụ", quantity: 1, unitPrice: serviceFee, amount: serviceFee, sortOrder: 1 });
    if (status === "PAID" && method === "VNPAY" || status === "UNPAID" && chance(0.25)) {
      counters.pay += 1;
      const ok = status === "PAID";
      paymentRows.push({ invoiceId: invId, provider: "VNPAY", status: ok ? "SUCCESS" : "EXPIRED", amount: finalAmount, transactionCode: code("PAY", plan.date, counters.pay), providerOrderId: `LD${plan.seq}`, paidAt: ok ? finishedAt : null, expiredAt: addDays(finishedAt, 1), createdAt: finishedAt });
    }
    noteRows.push({ userId: patient.id, type: "INVOICE_CREATED", title: "Hóa đơn mới", body: `Hóa đơn ${finalAmount.toLocaleString("vi-VN")} đ cho lần khám.`, entityType: "INVOICE", entityId: invId, dedupeKey: `load:${plan.id}:inv`, publishedAt: finishedAt, readAt: chance(0.65) ? addDays(finishedAt, 1) : null, createdAt: finishedAt });
    if (published) noteRows.push({ userId: patient.id, type: "MEDICAL_RESULT_PUBLISHED", title: "Kết quả khám đã có", body: "Kết quả khám của bạn đã được công bố.", entityType: "MEDICAL_RECORD", entityId: recordId, dedupeKey: `load:${plan.id}:result`, publishedAt: finishedAt, readAt: chance(0.7) ? addDays(finishedAt, 1) : null, createdAt: finishedAt });

    if (chance(0.65)) {
      const quality = traits.get(plan.doctorId)!.quality;
      const stars = (offset: number) => Math.max(1, Math.min(5, Math.round(quality + offset + (rand() - 0.5) * 1.6)));
      const doctorRating = stars(0.1);
      const serviceRating = stars(-0.1);
      const facilityRating = stars(0);
      const rating = Math.round(((doctorRating + serviceRating + facilityRating) / 3) * 10) / 10;
      const visible = chance(0.9);
      reviewRows.push({ rating, doctorRating, serviceRating, facilityRating, comment: chance(0.7) ? pick(COMMENTS[Math.round(rating)] ?? COMMENTS[4]) : null, isVisible: visible, moderationNote: visible ? null : "Nội dung chờ kiểm duyệt", moderatedAt: visible ? null : addDays(finishedAt, 2), appointmentId: plan.id, doctorId: plan.doctorId, createdAt: addDays(finishedAt, int(0, 5)) });
    }
  }

  await insert("lịch hẹn", apptRows, (rows) => prisma.appointment.createMany({ data: rows as never }));
  await insert("thông tin người khám theo lịch", infoRows, (rows) => prisma.appointmentPatientInfo.createMany({ data: rows as never }));
  await insert("bệnh án", recordRows, (rows) => prisma.medicalRecord.createMany({ data: rows as never }));
  await insert("kết quả xét nghiệm", labRows, (rows) => prisma.labResult.createMany({ data: rows as never }));
  await insert("đơn thuốc", rxRows, (rows) => prisma.prescription.createMany({ data: rows as never }));
  await insert("dòng đơn thuốc", rxItemRows, (rows) => prisma.prescriptionItem.createMany({ data: rows as never }));
  await insert("hóa đơn", invoiceRows, (rows) => prisma.invoice.createMany({ data: rows as never }));
  await insert("dòng hóa đơn", invoiceItemRows, (rows) => prisma.invoiceItem.createMany({ data: rows as never }));
  await insert("giao dịch VNPay", paymentRows, (rows) => prisma.paymentTransaction.createMany({ data: rows as never }));
  await insert("đánh giá bác sĩ", reviewRows, (rows) => prisma.review.createMany({ data: rows as never }));
  await insert("thông báo", noteRows, (rows) => prisma.notification.createMany({ data: rows as never, skipDuplicates: true }));

  await enrichCoverage({ imageUrl: IMAGE_URL, fileUrl: FILE_URL, rand, int, pick, chance });

  const summary = await prisma.review.groupBy({ by: ["doctorId"], where: { isVisible: true }, _avg: { rating: true }, _count: true });
  const avg = summary.map((s) => s._avg.rating ?? 0);
  console.log(`Hoàn tất. Đánh giá hiển thị trên ${summary.length} bác sĩ, trung bình từ ${Math.min(...avg).toFixed(1)} đến ${Math.max(...avg).toFixed(1)} sao.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
