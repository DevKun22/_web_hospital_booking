/**
 * Bộ dữ liệu mẫu: bác sĩ bổ sung, người khám, người thân, lịch khám, hồ sơ, đơn thuốc, hóa đơn, đánh giá và thông báo.
 * Mỗi lượt khám lấy trọn một tình huống trong seedLoadCases, nên chuyên khoa, tuổi, chẩn đoán, xét nghiệm, thuốc và tiền khớp nhau.
 *
 * Chỉ ghi vào dữ liệu do chính bộ này tạo (tài khoản có đuôi email @load.devkuncare.test, thuốc mã LD-*). Không sửa tài khoản, bác sĩ,
 * lịch khám, chuyên khoa, gói khám, bài viết hay cài đặt khác. Bác sĩ bổ sung đã có thì cập nhật tại chỗ vì có thể đã nhận lịch của người khám khác.
 *
 * Chạy sau `npm run seed:clinic`. Bắt buộc ALLOW_LOAD_SEED=true. Lần nạp đầu cần SEED_PASSWORD (từ 12 ký tự) cho bác sĩ bổ sung.
 * LOAD_SEED_RESET=true: thay bộ đã nạp. Xóa cũ và ghi mới nằm trong một giao dịch: lỗi giữa chừng thì dữ liệu cũ còn nguyên.
 * Cơ sở dữ liệu không nằm trên máy này: cần thêm LOAD_SEED_ALLOW_REMOTE=true.
 * Số lượng: LOAD_PATIENTS (1500), LOAD_EXTRA_DOCTORS (27), LOAD_APPOINTMENTS (12000), LOAD_DAYS_BACK (177), LOAD_SEED (hạt giống ngẫu nhiên).
 */
import { randomUUID } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { hashPassword } from "../utils/password.js";
import { buildTimeSlots } from "../utils/time.js";
import {
  CASES_BY_DEPARTMENT, EXPERTISE_BY_DEPARTMENT, RETIRED_MEDICINE_CODES, SAMPLE_MEDICINES, drugQuantity,
  type SampleCase, type SampleGender,
} from "./seedLoadCases.js";

const DOMAIN = "load.devkuncare.test";
const SAMPLE_EMAIL = { endsWith: `@${DOMAIN}` };
const num = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
};
const PATIENTS = num("LOAD_PATIENTS", 1500);
const EXTRA_DOCTORS = num("LOAD_EXTRA_DOCTORS", 27);
const APPOINTMENTS = num("LOAD_APPOINTMENTS", 12000);
const DAYS_BACK = num("LOAD_DAYS_BACK", 177);
const DAYS_AHEAD = 14;
// Lịch sắp tới chỉ giữ ở mức vừa đủ xem: hết ngày mà không ai tiếp nhận thì hệ thống tự ghi nhận là không đến khám.
const UPCOMING_SHARE = 0.025;
// Hóa đơn chưa trả và đơn chờ cấp chỉ xuất hiện ở vài ngày gần nhất, để hàng đợi của quầy giống một ngày làm việc thật.
const OPEN_WORK_DAYS = 3;
const NOTICE_DAYS = 60;

// Số ngẫu nhiên có hạt giống: chạy lại cho cùng bộ dữ liệu.
let state = num("LOAD_SEED", 20261226) >>> 0;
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
  let roll = rand() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries[entries.length - 1][0];
};

const DAY_MS = 86_400_000;
const startOfTodayUtc = () => new Date(`${new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);
/** Giờ Việt Nam trong ngày khám đổi sang giờ quốc tế. */
const at = (date: Date, time: string) => {
  const [h, m] = time.split(":").map(Number);
  return addMinutes(date, h * 60 + m - 420);
};
const ymd = (date: Date) => date.toISOString().slice(0, 10).replaceAll("-", "");
const yearsBetween = (from: Date, to: Date) => Math.floor((to.getTime() - from.getTime()) / (365.25 * DAY_MS));
const money = (value: number) => `${value.toLocaleString("vi-VN")} đ`;

const LAST = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const MIDDLE = { MALE: ["Văn", "Minh", "Quốc", "Đức", "Hữu", "Thanh", "Gia", "Anh", "Công", "Xuân"], FEMALE: ["Thị", "Ngọc", "Thu", "Kim", "Bích", "Hồng", "Mai", "Phương", "Thùy", "Diệu"] };
const FIRST = {
  MALE: ["Hùng", "Nam", "Khôi", "Bảo", "Dũng", "Long", "Tuấn", "Phúc", "Đạt", "Hiếu", "Khang", "Sơn", "Quân", "Thịnh", "Trung"],
  FEMALE: ["Lan", "Hà", "Linh", "Ngân", "Trang", "Thảo", "Vy", "Hạnh", "Nhi", "Yến", "Chi", "My", "Oanh", "Phượng", "Quyên"],
};
const personName = (gender: SampleGender, last = pick(LAST)) => `${last} ${pick(MIDDLE[gender])} ${pick(FIRST[gender])}`;
const slugify = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const phone = (n: number) => `09${String(10_000_000 + n).slice(-8)}`;

const COMMENTS: Record<number, string[]> = {
  5: ["Bác sĩ khám kỹ, giải thích dễ hiểu, mình rất yên tâm.", "Đặt lịch nhanh, đến đúng giờ là được khám.", "Bác sĩ tận tâm, dặn dò rõ ràng, sẽ quay lại tái khám.", "Nhân viên nhiệt tình, thanh toán thuận tiện.", "Khám nhẹ nhàng, hỏi bệnh kỹ, hướng dẫn chi tiết."],
  4: ["Khám tốt, chỉ hơi chờ một chút.", "Bác sĩ nhiệt tình, cơ sở gọn gàng.", "Quy trình rõ ràng, dễ làm theo.", "Hài lòng, mong có thêm khung giờ buổi tối."],
  3: ["Khám ổn nhưng thời gian chờ hơi lâu.", "Bác sĩ ổn, phần hướng dẫn thanh toán chưa rõ."],
  2: ["Chờ lâu hơn giờ hẹn, mong cải thiện.", "Chưa hài lòng về thời gian chờ."],
  1: ["Phải chờ quá lâu, mong cơ sở cải thiện."],
};

async function guard() {
  if (process.env.ALLOW_LOAD_SEED !== "true") throw new Error("Đặt ALLOW_LOAD_SEED=true để nạp dữ liệu mẫu.");
  if (process.env.NODE_ENV === "production") throw new Error("Không nạp dữ liệu mẫu khi NODE_ENV=production.");
  const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.DATABASE_URL ?? "");
  if (!local && process.env.LOAD_SEED_ALLOW_REMOTE !== "true") throw new Error("Cơ sở dữ liệu không nằm trên máy này; đặt LOAD_SEED_ALLOW_REMOTE=true nếu chắc chắn.");
  if (process.env.LOAD_SEED_RESET !== "true" && (await prisma.user.count({ where: { email: SAMPLE_EMAIL } }))) {
    throw new Error("Dữ liệu mẫu đã có. Đặt LOAD_SEED_RESET=true để thay bằng bộ mới.");
  }
}

type Person = { ownerId: string; ownerPhone: string; ownerEmail: string; dependentId: string | null; fullName: string; gender: SampleGender; dob: Date; hasBHYT: boolean; bhytCode: string | null; address: string; cccd: string | null; allergies: string | null; joined: Date };

/** Người khám và người thân: con, cha mẹ, vợ chồng có tuổi và giới hợp lý so với chủ tài khoản. */
function buildPeople(today: Date) {
  const users: Prisma.UserCreateManyInput[] = [];
  const profiles: Prisma.PatientProfileCreateManyInput[] = [];
  const dependents: Prisma.DependentProfileCreateManyInput[] = [];
  const people: Person[] = [];
  const allergy = () => (chance(0.12) ? pick(["Penicillin", "Hải sản", "Phấn hoa", "Bụi nhà"]) : null);
  const bornYearsAgo = (years: number) => addDays(today, -Math.floor(years * 365.25) - int(1, 360));
  for (let index = 0; index < PATIENTS; index += 1) {
    const id = randomUUID();
    const gender: SampleGender = chance(0.45) ? "MALE" : "FEMALE";
    const last = pick(LAST);
    const fullName = personName(gender, last);
    const age = weighted([[int(18, 29), 25], [int(30, 45), 40], [int(46, 60), 22], [int(61, 78), 13]] as const);
    const dob = bornYearsAgo(age);
    // Một phần đã có tài khoản từ trước, phần còn lại đăng ký rải đều nên tháng nào cũng có người khám mới.
    const joined = at(addDays(today, chance(0.4) ? -int(DAYS_BACK, DAYS_BACK + 60) : -int(3, DAYS_BACK)), `${int(7, 21)}:${int(10, 59)}`);
    const hasBHYT = chance(0.6);
    const email = `bn${String(index + 1).padStart(5, "0")}@${DOMAIN}`;
    const person: Person = {
      ownerId: id, ownerPhone: phone(index), ownerEmail: email, dependentId: null, fullName, gender, dob, hasBHYT,
      bhytCode: hasBHYT ? `DN479${String(1_000_000_000 + index).slice(-10)}` : null,
      address: `${int(1, 300)} đường ${pick(["Lê Lợi", "Trần Hưng Đạo", "Nguyễn Huệ", "Hai Bà Trưng", "Điện Biên Phủ"])}, TP. Hồ Chí Minh`,
      cccd: `079${String(1_000_000_000 + index).slice(-9)}`, allergies: allergy(), joined,
    };
    users.push({ id, fullName, email, phone: person.ownerPhone, role: "PATIENT", isEmailVerified: true, isActive: true, termsAcceptedAt: joined, termsVersion: "v1", createdAt: joined });
    const height = gender === "MALE" ? int(160, 180) : int(150, 168);
    profiles.push({
      userId: id, dateOfBirth: dob, gender, cccd: person.cccd, address: person.address, hasBHYT, healthInsuranceCode: person.bhytCode, registeredHospital: hasBHYT ? "Cơ sở khám ban đầu theo thẻ" : null,
      bloodType: weighted([["O", 42], ["B", 30], ["A", 22], ["AB", 6]] as const), height, weight: Math.round((height / 100) ** 2 * int(19, 26)), allergies: person.allergies,
      healthConsentAt: joined, healthConsentVersion: "v1",
    });
    people.push(person);
    const addDependent = (relationship: "CHILD" | "PARENT" | "SPOUSE", kinGender: SampleGender, kinAge: number, kinLast: string) => {
      const kin: Person = {
        ...person, dependentId: randomUUID(), fullName: personName(kinGender, kinLast), gender: kinGender, dob: bornYearsAgo(kinAge), allergies: allergy(), hasBHYT: true, cccd: null,
        bhytCode: `${relationship === "CHILD" && kinAge < 6 ? "TE1" : "GD4"}79${String(2_000_000_000 + dependents.length).slice(-10)}`,
      };
      people.push(kin);
      dependents.push({ id: kin.dependentId!, ownerId: id, fullName: kin.fullName, relationship, gender: kinGender, dateOfBirth: kin.dob, address: kin.address, hasBHYT: true, healthInsuranceCode: kin.bhytCode, allergies: kin.allergies, isActive: true, consentConfirmedAt: joined, createdAt: joined });
    };
    const gender2 = (): SampleGender => (chance(0.5) ? "MALE" : "FEMALE");
    if (age >= 26 && age <= 48 && chance(0.55)) for (let i = int(1, 2); i > 0; i -= 1) addDependent("CHILD", gender2(), int(1, Math.min(14, age - 24)), last);
    if (age >= 25 && age <= 52 && chance(0.15)) { const g = gender2(); addDependent("PARENT", g, age + int(22, 32), g === "MALE" ? last : pick(LAST)); }
    if (age >= 28 && chance(0.12)) addDependent("SPOUSE", gender === "MALE" ? "FEMALE" : "MALE", Math.max(22, age + int(-4, 4)), pick(LAST));
  }
  return { users, profiles, dependents, people };
}

/** Hồ sơ bác sĩ bổ sung: học hàm, kinh nghiệm và phí khám đi cùng nhau. */
function doctorProfile(fullName: string, departmentName: string, today: Date) {
  const experience = int(5, 28);
  const title = experience >= 18 ? pick(["BS.CKII", "TS.BS"]) : experience >= 9 ? pick(["BS.CKI", "ThS.BS"]) : "BS";
  const expertise = EXPERTISE_BY_DEPARTMENT[departmentName] ?? ["Khám và tư vấn điều trị"];
  const year = today.getUTCFullYear();
  const joined = year - int(2, Math.min(8, experience - 2));
  return {
    title, experience, expertise, specialization: departmentName.replace(/^Khoa /, "").replace(/^./, (letter) => letter.toLocaleUpperCase("vi")),
    consultationFee: experience >= 18 ? int(30, 35) * 10_000 : experience >= 9 ? int(23, 29) * 10_000 : int(17, 22) * 10_000,
    bio: `${title} ${fullName} có ${experience} năm kinh nghiệm, khám và điều trị tại chuyên khoa ${departmentName.replace(/^Khoa /, "").toLowerCase()}. Bác sĩ thường khám ${expertise.slice(0, 2).join(", ").toLowerCase()}.`,
    motto: null, memberships: [] as string[],
    careerTimeline: [{ period: `${joined} - nay`, place: "DevKunCare", role: "Bác sĩ khám ngoại trú" }, { period: `${year - experience} - ${joined}`, place: "Bệnh viện đa khoa khu vực", role: "Bác sĩ điều trị" }],
    profileReviewerName: "Quản trị DevKunCare", profileUpdatedAt: addDays(today, -int(10, 120)),
  };
}

async function prepareDoctors(today: Date, departments: { id: string; name: string }[], facilityId: string) {
  const existing = await prisma.doctorProfile.findMany({ where: { user: { email: SAMPLE_EMAIL } }, select: { id: true, department: { select: { name: true } }, user: { select: { fullName: true } } }, orderBy: { id: "asc" } });
  if (existing.length) {
    return { updates: existing.map((doctor) => ({ id: doctor.id, data: doctorProfile(doctor.user.fullName, doctor.department.name, today) })), users: [], profiles: [], schedules: [], slots: [] };
  }
  if ((process.env.SEED_PASSWORD ?? "").length < 12) throw new Error("Đặt SEED_PASSWORD (tối thiểu 12 ký tự) để tạo bác sĩ bổ sung.");
  const password = await hashPassword(process.env.SEED_PASSWORD!);
  const takenSlugs = new Set((await prisma.doctorProfile.findMany({ select: { slug: true } })).map((doctor) => doctor.slug));
  const takenNames = new Set<string>();
  const users: Prisma.UserCreateManyInput[] = [];
  const profiles: Prisma.DoctorProfileCreateManyInput[] = [];
  const schedules: Prisma.DoctorScheduleCreateManyInput[] = [];
  const slots: Prisma.DoctorTimeSlotCreateManyInput[] = [];
  for (let index = 0; index < EXTRA_DOCTORS; index += 1) {
    const department = departments[index % departments.length];
    let fullName = "";
    do fullName = personName(chance(0.5) ? "MALE" : "FEMALE"); while (takenNames.has(fullName) || takenSlugs.has(slugify(fullName)));
    takenNames.add(fullName);
    const userId = randomUUID();
    const doctorId = randomUUID();
    users.push({ id: userId, fullName, email: `doctor${String(index + 1).padStart(3, "0")}@${DOMAIN}`, phone: phone(500_000 + index), role: "DOCTOR", password, isActive: true, isEmailVerified: true });
    profiles.push({ id: doctorId, userId, slug: slugify(fullName), departmentId: department.id, isAvailable: true, ...doctorProfile(fullName, department.name, today) });
    for (const dayOfWeek of [1, 2, 3, 4, 5, 6]) for (const [startTime, endTime] of [["08:00", "11:30"], ["13:30", "16:30"]]) {
      const scheduleId = randomUUID();
      schedules.push({ id: scheduleId, doctorId, facilityId, dayOfWeek, startTime, endTime, slotDuration: 30, isActive: true });
      for (let offset = 0; offset < DAYS_AHEAD; offset += 1) {
        const date = addDays(today, offset);
        if (date.getUTCDay() === dayOfWeek) for (const slot of buildTimeSlots(startTime, endTime, 30)) slots.push({ id: randomUUID(), doctorId, facilityId, scheduleId, date, startTime: slot.startTime, endTime: slot.endTime });
      }
    }
  }
  return { updates: [], users, profiles, schedules, slots };
}

type Slot = { id: string; doctorId: string; facilityId: string | null; date: Date; startTime: string; endTime: string };
type Visit = Slot & { status: "COMPLETED" | "NO_SHOW" | "CANCELLED_BY_PATIENT" | "CANCELLED_BY_DOCTOR" | "CANCELLED_BY_ADMIN" | "RESCHEDULED" | "CONFIRMED" | "PENDING_CONFIRM" };
const HOLDS_SLOT = new Set<Visit["status"]>(["COMPLETED", "NO_SHOW", "CONFIRMED", "PENDING_CONFIRM"]);

async function main() {
  await guard();
  const today = startOfTodayUtc();
  const [departments, packages, facility, admin, pharmacist, baseMedicines] = await Promise.all([
    prisma.department.findMany({ where: { isActive: true, name: { in: Object.keys(CASES_BY_DEPARTMENT) } }, orderBy: { name: "asc" } }),
    prisma.package.findMany({ where: { isActive: true } }),
    prisma.facility.findFirst({ where: { isActive: true }, orderBy: { isDefault: "desc" } }),
    prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } }),
    prisma.user.findFirst({ where: { role: "PHARMACIST" }, orderBy: { createdAt: "asc" } }),
    prisma.medicine.findMany(),
  ]);
  if (!departments.length || !facility || !admin || !pharmacist) throw new Error("Chưa có dữ liệu nền: chạy `npm run seed:clinic` trước.");

  const medicineIds = new Map(baseMedicines.map((medicine) => [medicine.code, medicine.id]));
  const newMedicines = SAMPLE_MEDICINES.filter((item) => !medicineIds.has(item.code)).map((item) => ({ ...item, id: randomUUID(), stock: item.unit === "viên" || item.unit === "gói" ? int(600, 2400) : int(60, 240) }));
  for (const item of newMedicines) medicineIds.set(item.code, item.id);
  const medicines = new Map([
    ...baseMedicines.map((item) => [item.code, { id: item.id, name: item.name, unit: item.unit, price: item.unitPrice }] as const),
    ...SAMPLE_MEDICINES.map((item) => [item.code, { id: medicineIds.get(item.code)!, name: item.name, unit: item.unit, price: item.price }] as const),
  ]);

  const doctorPlan = await prepareDoctors(today, departments, facility.id);
  const { users, profiles, dependents, people } = buildPeople(today);

  // Bác sĩ nhận lịch: bác sĩ sẵn có (chỉ đọc) và bác sĩ bổ sung.
  const updated = new Map(doctorPlan.updates.map((item) => [item.id, item.data.consultationFee]));
  const current = await prisma.doctorProfile.findMany({ where: { isAvailable: true, departmentId: { in: departments.map((d) => d.id) } }, select: { id: true, userId: true, departmentId: true, consultationFee: true, user: { select: { fullName: true } }, schedules: { where: { isActive: true } } } });
  const doctors = [
    ...current.map((d) => ({ id: d.id, userId: d.userId, name: d.user.fullName, departmentId: d.departmentId, fee: updated.get(d.id) ?? d.consultationFee, schedules: d.schedules.map((s) => ({ ...s, facilityId: s.facilityId ?? facility.id })) })),
    ...doctorPlan.profiles.map((d, index) => ({ id: d.id!, userId: d.userId, name: doctorPlan.users[index].fullName, departmentId: d.departmentId, fee: d.consultationFee!, schedules: doctorPlan.schedules.filter((s) => s.doctorId === d.id).map((s) => ({ dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime, slotDuration: 30, facilityId: facility.id })) })),
  ].filter((d) => d.schedules.length).map((d) => ({ ...d, weight: 0.6 + rand() * 1.4, quality: 4.15 + rand() * 0.6 }));
  const doctorById = new Map(doctors.map((d) => [d.id, d]));
  const departmentName = new Map(departments.map((d) => [d.id, d.name]));

  // Khung giờ: chỉ tránh khung đang gắn với lịch không thuộc bộ mẫu.
  const slotKey = (doctorId: string, date: Date, startTime: string) => `${doctorId}|${ymd(date)}|${startTime}`;
  const notSample = { appointments: { some: { patientEmail: { not: SAMPLE_EMAIL } } } };
  const takenPast = new Set((await prisma.doctorTimeSlot.findMany({ where: { date: { lt: today }, ...notSample }, select: { doctorId: true, date: true, startTime: true } })).map((s) => slotKey(s.doctorId, s.date, s.startTime)));
  const openSlots: Slot[] = [
    ...(await prisma.doctorTimeSlot.findMany({
      where: { date: { gte: addDays(today, 1), lt: addDays(today, DAYS_AHEAD) }, doctorId: { in: [...doctorById.keys()] }, capacity: 1, OR: [{ status: "AVAILABLE", appointments: { none: {} } }, { status: "BOOKED", appointments: { some: { patientEmail: SAMPLE_EMAIL } } }] },
      select: { id: true, doctorId: true, facilityId: true, date: true, startTime: true, endTime: true }, orderBy: { id: "asc" },
    })),
    ...doctorPlan.slots.filter((s) => (s.date as Date) > today).map((s) => ({ id: s.id!, doctorId: s.doctorId, facilityId: s.facilityId ?? null, date: s.date as Date, startTime: s.startTime, endTime: s.endTime })),
  ];

  const visits: Visit[] = [];
  const upcoming = Math.min(openSlots.length, Math.round(APPOINTMENTS * UPCOMING_SHARE));
  const doctorEntries = doctors.map((d) => [d, d.weight] as const);
  for (let attempts = 0; visits.length < APPOINTMENTS - upcoming && attempts < APPOINTMENTS * 40; attempts += 1) {
    const doctor = weighted(doctorEntries);
    const date = addDays(today, -int(1, DAYS_BACK));
    const shifts = doctor.schedules.filter((s) => s.dayOfWeek === date.getUTCDay());
    if (!shifts.length) continue;
    const shift = pick(shifts);
    const time = pick(buildTimeSlots(shift.startTime, shift.endTime, shift.slotDuration));
    const key = slotKey(doctor.id, date, time.startTime);
    if (takenPast.has(key)) continue;
    takenPast.add(key);
    const status = weighted([["COMPLETED", 83], ["CANCELLED_BY_PATIENT", 7], ["NO_SHOW", 4], ["RESCHEDULED", 3], ["CANCELLED_BY_DOCTOR", 1.5], ["CANCELLED_BY_ADMIN", 1.5]] as const);
    visits.push({ id: randomUUID(), doctorId: doctor.id, facilityId: shift.facilityId, date, startTime: time.startTime, endTime: time.endTime, status });
  }
  for (let i = 0; i < upcoming; i += 1) {
    const j = int(i, openSlots.length - 1);
    [openSlots[i], openSlots[j]] = [openSlots[j], openSlots[i]];
    visits.push({ ...openSlots[i], status: chance(0.75) ? "CONFIRMED" : "PENDING_CONFIRM" });
  }
  visits.sort((a, b) => a.date.getTime() - b.date.getTime() || a.startTime.localeCompare(b.startTime));

  // Mã không trùng với lịch, hóa đơn, đơn thuốc và hồ sơ của người khám khác.
  const keep = { patient: { email: { not: SAMPLE_EMAIL } } };
  const takenCodes = new Set((await Promise.all([
    prisma.appointment.findMany({ where: keep, select: { bookingCode: true } }).then((rows) => rows.map((r) => r.bookingCode)),
    prisma.invoice.findMany({ where: keep, select: { invoiceCode: true, barcode: true } }).then((rows) => rows.flatMap((r) => [r.invoiceCode, r.barcode])),
    prisma.medicalRecord.findMany({ where: keep, select: { recordCode: true } }).then((rows) => rows.map((r) => r.recordCode)),
    prisma.prescription.findMany({ where: keep, select: { prescriptionCode: true } }).then((rows) => rows.map((r) => r.prescriptionCode)),
    prisma.paymentTransaction.findMany({ where: { invoice: keep }, select: { transactionCode: true } }).then((rows) => rows.map((r) => r.transactionCode)),
  ])).flat());
  const counters = new Map<string, number>();
  const nextCode = (prefix: string, date: Date, digits = 6) => {
    for (;;) {
      const seq = (counters.get(prefix) ?? 0) + 1;
      counters.set(prefix, seq);
      const code = `${prefix}${ymd(date)}${String(seq).padStart(digits, "0")}`;
      if (!takenCodes.has(code)) return code;
    }
  };

  const rows = {
    appointments: [] as Prisma.AppointmentCreateManyInput[], links: [] as { id: string; from: string; reason: string }[], infos: [] as Prisma.AppointmentPatientInfoCreateManyInput[],
    records: [] as Prisma.MedicalRecordCreateManyInput[], labs: [] as Prisma.LabResultCreateManyInput[], prescriptions: [] as Prisma.PrescriptionCreateManyInput[], drugs: [] as Prisma.PrescriptionItemCreateManyInput[],
    invoices: [] as Prisma.InvoiceCreateManyInput[], lines: [] as Prisma.InvoiceItemCreateManyInput[], payments: [] as Prisma.PaymentTransactionCreateManyInput[], reviews: [] as Prisma.ReviewCreateManyInput[], notices: [] as Prisma.NotificationCreateManyInput[],
  };
  const pastSlots: Prisma.DoctorTimeSlotCreateManyInput[] = [];
  const bookedSlotIds: string[] = [];
  const busy = new Set<string>();
  const waitingMove = new Map<string, { id: string; reason: string; person: Person; sample: SampleCase; packageId: string | null }>();
  const personKey = (person: Person, date: Date) => `${person.dependentId ?? person.ownerId}|${ymd(date)}`;
  const children = people.filter((p) => yearsBetween(p.dob, today) < 16);
  const adults = people.filter((p) => yearsBetween(p.dob, today) >= 18);
  // Người dị ứng penicillin không được kê kháng sinh nhóm này; dị ứng hải sản không dùng glucosamin.
  const conflicts = (person: Person, sample: SampleCase) => sample.drugs?.some((drug) => (person.allergies === "Penicillin" && ["AMOX500", "AUG625"].includes(drug.code)) || (person.allergies === "Hải sản" && drug.code === "LD-042")) ?? false;
  const findPerson = (sample: SampleCase, date: Date) => {
    const pool = sample.ages[1] <= 16 ? children : adults;
    for (let i = 0; i < 400; i += 1) {
      const person = pick(pool);
      const age = yearsBetween(person.dob, date);
      if (age < sample.ages[0] || age > sample.ages[1] || (sample.gender && person.gender !== sample.gender) || conflicts(person, sample) || person.joined > addDays(date, -1) || busy.has(personKey(person, date))) continue;
      return person;
    }
    return null;
  };

  for (const visit of visits) {
    const doctor = doctorById.get(visit.doctorId)!;
    const cases = CASES_BY_DEPARTMENT[departmentName.get(doctor.departmentId)!];
    // Lịch đã đổi được nối với lần khám kế tiếp của cùng bác sĩ, cùng người và cùng lý do.
    const moved = visit.status === "COMPLETED" || visit.status === "CONFIRMED" ? waitingMove.get(doctor.id) : undefined;
    const reuse = moved && !busy.has(personKey(moved.person, visit.date)) ? moved : undefined;
    if (reuse) waitingMove.delete(doctor.id);
    let pack = reuse ? packages.find((p) => p.id === reuse.packageId) : chance(0.3) ? pick([...packages.filter((p) => p.departmentId === doctor.departmentId), undefined]) : undefined;
    let sample = reuse?.sample ?? weighted(cases.filter((c) => Boolean(c.inPackage) === Boolean(pack)).map((c) => [c, c.weight] as const));
    let person = reuse?.person ?? findPerson(sample, visit.date);
    if (!person) {
      pack = undefined;
      sample = cases.filter((c) => !c.inPackage).sort((a, b) => b.ages[1] - b.ages[0] - (a.ages[1] - a.ages[0]))[0];
      person = findPerson(sample, visit.date);
    }
    if (!person) continue;
    busy.add(personKey(person, visit.date));

    const isPast = visit.date < today;
    const holds = HOLDS_SLOT.has(visit.status);
    let timeSlotId: string | null = null;
    if (holds && isPast) {
      timeSlotId = randomUUID();
      pastSlots.push({ id: timeSlotId, doctorId: doctor.id, facilityId: visit.facilityId, date: visit.date, startTime: visit.startTime, endTime: visit.endTime, status: "BOOKED", bookedCount: 1 });
    } else if (holds) {
      timeSlotId = visit.id;
      bookedSlotIds.push(visit.id);
    }
    const appointmentId = randomUUID();
    const reason = reuse?.reason ?? pick(sample.reasons);
    const bookedAt = new Date(Math.min(at(addDays(visit.date, -int(1, 10)), `${String(int(7, 21)).padStart(2, "0")}:${pick(["05", "17", "32", "48"])}`).getTime(), Date.now() - int(1, 20) * 3_600_000));
    const createdAt = new Date(Math.max(bookedAt.getTime(), addMinutes(person.joined, int(3, 90)).getTime()));
    const started = at(visit.date, visit.startTime);
    const finishedAt = addMinutes(at(visit.date, visit.endTime), int(0, 8));
    const done = visit.status === "COMPLETED";
    const cancelled = visit.status.startsWith("CANCELLED");
    const base = pack ? pack.basePrice : doctor.fee;
    const serviceFee = pack ? pack.serviceFee : 0;
    const bookingCode = nextCode("BK", visit.date);
    const daysAgo = Math.round((today.getTime() - visit.date.getTime()) / DAY_MS);
    const notify = (type: Prisma.NotificationCreateManyInput["type"], title: string, body: string, entityType: string, entityId: string, when: Date, key: string) => {
      if (daysAgo > NOTICE_DAYS) return;
      rows.notices.push({ userId: person.ownerId, type, title, body, entityType, entityId, dedupeKey: `load:${appointmentId}:${key}`, scheduledAt: when, publishedAt: when, dispatchedAt: when, readAt: daysAgo > 3 || chance(0.5) ? addMinutes(when, int(3, 240)) : null, createdAt: when });
    };

    // Tiền: phí khám hoặc gói, phí dịch vụ, tiền thuốc đã phát hành; bảo hiểm trả 80% phí khám khi đúng tuyến.
    const lines: Prisma.InvoiceItemCreateManyInput[] = [];
    const invoiceId = randomUUID();
    const addLine = (type: Prisma.InvoiceItemCreateManyInput["type"], description: string, quantity: number, unitPrice: number, prescriptionItemId?: string) => lines.push({ invoiceId, type, description, quantity, unitPrice, amount: quantity * unitPrice, sortOrder: lines.length, prescriptionItemId });
    addLine(pack ? "PACKAGE" : "CONSULTATION", pack ? pack.name : "Phí khám", 1, base);
    if (serviceFee) addLine("SERVICE_FEE", "Phí dịch vụ đặt lịch", 1, serviceFee);
    const insured = done && !pack && person.hasBHYT && chance(0.45);
    const discount = insured ? Math.floor(base * 0.8) : 0;

    const open = done && daysAgo <= OPEN_WORK_DAYS;
    const paid = done && !(open && chance(0.12));
    const draftRecord = open && !paid && chance(0.3);
    const drugs = draftRecord ? undefined : sample.drugs;
    if (done) {
      const recordId = randomUUID();
      const publishedAt = draftRecord ? null : addMinutes(finishedAt, int(1, 20));
      rows.records.push({
        id: recordId, recordCode: nextCode("MR", visit.date), appointmentId, patientId: person.ownerId, doctorId: doctor.id, symptoms: sample.symptoms, diagnosis: sample.diagnosis, treatment: sample.treatment,
        doctorNotes: sample.followUp ? `Tái khám sau ${sample.followUp} ngày.` : null, status: draftRecord ? "DRAFT" : "PUBLISHED", publishedAt, createdAt: started,
      });
      for (const item of sample.labs ?? []) {
        const numeric = "min" in item;
        rows.labs.push({
          medicalRecordId: recordId, testName: item.name, resultValue: numeric ? (item.min + rand() * (item.max - item.min)).toFixed(item.digits).replace(".", ",") : item.text,
          unit: numeric ? item.unit : null, referenceRange: numeric ? item.range : null, conclusion: item.note, createdAt: addMinutes(started, 15),
        });
      }
      if (drugs) {
        const prescriptionId = randomUUID();
        const selfBuy = chance(0.12);
        // Đơn tự mua cũng được quầy thuốc xác nhận xong, chỉ khác là không trừ kho và không tính tiền.
        const closed = paid && !(open && chance(0.3));
        const dispensed = closed && !selfBuy;
        const dispensedAt = closed ? addMinutes(finishedAt, int(15, 60)) : null;
        rows.prescriptions.push({
          id: prescriptionId, prescriptionCode: nextCode("PR", visit.date), medicalRecordId: recordId, appointmentId, patientId: person.ownerId, doctorId: doctor.id, status: "ISSUED", note: null, issuedAt: finishedAt,
          dispenseStatus: closed ? "DISPENSED" : "NOT_DISPENSED", dispensedAt, dispensedById: closed ? pharmacist.id : null, createdAt: finishedAt,
        });
        drugs.forEach((drug, order) => {
          const medicine = medicines.get(drug.code);
          if (!medicine) throw new Error(`Chưa có thuốc ${drug.code} trong danh mục.`);
          const id = randomUUID();
          const quantity = drugQuantity(drug);
          rows.drugs.push({
            id, prescriptionId, medicineId: medicine.id, medicineName: medicine.name, unit: medicine.unit, quantity, sortOrder: order,
            dosage: typeof drug.dose === "number" ? `${drug.dose} ${medicine.unit}` : drug.dose, frequency: `${drug.perDay} lần/ngày`, duration: `${drug.days} ngày`, instruction: drug.how ?? null,
            fulfillmentStatus: selfBuy ? "OUTSIDE" : dispensed ? "DISPENSED" : "PENDING", fulfillmentNote: selfBuy ? "Người khám tự mua bên ngoài" : null, dispensedQuantity: dispensed ? quantity : 0,
          });
          if (!selfBuy) addLine("MEDICINE", medicine.name, quantity, medicine.price, id);
        });
        notify("PRESCRIPTION_ISSUED", "Đơn thuốc đã sẵn sàng", `Bác sĩ ${doctor.name} đã kê đơn thuốc cho lần khám ${bookingCode}.`, "PRESCRIPTION", prescriptionId, finishedAt, "prescription");
      }
      if (publishedAt) notify("MEDICAL_RESULT_PUBLISHED", "Kết quả khám đã có", `Kết quả khám ${bookingCode} đã được công bố.`, "MEDICAL_RECORD", recordId, publishedAt, "record");
    }

    const total = lines.reduce((sum, line) => sum + line.amount, 0);
    const finalAmount = total - discount;
    // Cơ sở hủy sau khi người khám đã trả trước thì có hóa đơn hoàn tiền.
    const refunded = (visit.status === "CANCELLED_BY_DOCTOR" || visit.status === "CANCELLED_BY_ADMIN") && chance(0.25);
    const cancelReason = visit.status === "CANCELLED_BY_PATIENT" ? pick(["Bận việc đột xuất", "Sức khỏe đã ổn hơn", "Muốn chọn ngày khác"]) : cancelled ? pick(["Bác sĩ có lịch họp chuyên môn đột xuất", "Bác sĩ nghỉ phép"]) : null;
    const cancelledAt = cancelled ? new Date(Math.max(createdAt.getTime() + 3_600_000, started.getTime() - int(4, 40) * 3_600_000)) : null;
    if (done || refunded) {
      const method = refunded ? "VNPAY" as const : weighted([["VNPAY", 45], ["CASH", 30], ["CARD", 10], ["BANK_TRANSFER", 15]] as const);
      const issuedAt = refunded ? addMinutes(createdAt, 5) : addMinutes(finishedAt, 1);
      const paidAt = paid || refunded ? addMinutes(issuedAt, int(2, 12)) : null;
      const invoiceCode = nextCode("INV", visit.date);
      rows.invoices.push({
        id: invoiceId, invoiceCode, barcode: nextCode("BC", visit.date, 9), appointmentId, patientId: person.ownerId, totalAmount: total, bhytDiscount: discount, finalAmount,
        insuranceEligibleAmount: insured ? base : 0, insuranceCoverageRate: insured ? 80 : 0, insuranceRouteType: insured ? "RIGHT_ROUTE" : null, insuranceNote: insured ? "Bảo hiểm chi trả 80% phí khám." : null,
        status: refunded ? "REFUNDED" : paid ? "PAID" : "UNPAID", paymentMethod: paidAt ? method : null, paidAt, createdAt: issuedAt,
        ...(refunded ? { refundReason: cancelReason, refundedAt: addMinutes(cancelledAt!, 60), refundedAmount: finalAmount, refundReference: `MAU-RF-${bookingCode}`, refundAttemptedAt: addMinutes(cancelledAt!, 60) } : {}),
      });
      rows.lines.push(...lines);
      if (paidAt && method === "VNPAY") rows.payments.push({ invoiceId, provider: "VNPAY", status: "SUCCESS", amount: finalAmount, transactionCode: nextCode("PAY", visit.date), providerOrderId: `MAU${bookingCode}`, paidAt, expiredAt: addMinutes(issuedAt, 15), createdAt: issuedAt });
      if (done) notify("INVOICE_CREATED", "Hóa đơn mới", `Hóa đơn ${invoiceCode} của lần khám ${bookingCode}: ${money(finalAmount)}.`, "INVOICE", invoiceId, issuedAt, "invoice");
    }

    rows.appointments.push({
      id: appointmentId, bookingCode, appointmentDate: visit.date, startTime: visit.startTime, endTime: visit.endTime, status: visit.status, reason, patientName: person.fullName, patientPhone: person.ownerPhone, patientEmail: person.ownerEmail,
      estimatedPrice: base, serviceFee, bhytDiscount: discount, finalAmount, patientId: person.ownerId, dependentProfileId: person.dependentId, facilityId: visit.facilityId, doctorId: doctor.id, departmentId: doctor.departmentId, packageId: pack?.id ?? null, timeSlotId,
      confirmedAt: visit.status === "PENDING_CONFIRM" ? null : addMinutes(createdAt, 20), completedAt: done ? finishedAt : null, createdAt, cancelledAt, cancelledReason: cancelReason,
      cancelledByRole: visit.status === "CANCELLED_BY_PATIENT" ? "PATIENT" : visit.status === "CANCELLED_BY_DOCTOR" ? "DOCTOR" : visit.status === "CANCELLED_BY_ADMIN" ? "ADMIN" : null,
      cancelledById: visit.status === "CANCELLED_BY_PATIENT" ? person.ownerId : visit.status === "CANCELLED_BY_DOCTOR" ? doctor.userId : visit.status === "CANCELLED_BY_ADMIN" ? admin.id : null,
      ...(visit.status === "RESCHEDULED" ? { rescheduledAt: addMinutes(createdAt, 180), rescheduledReason: "Trùng lịch công việc" } : {}),
    });
    rows.infos.push({ appointmentId, gender: person.gender, dateOfBirth: person.dob, address: person.address, cccd: person.cccd, hasBHYT: person.hasBHYT, healthInsuranceCode: person.bhytCode, allergies: person.allergies, healthConsentAt: createdAt, healthConsentVersion: "v1" });
    if (reuse) rows.links.push({ id: appointmentId, from: reuse.id, reason: "Trùng lịch công việc" });
    if (visit.status === "RESCHEDULED") waitingMove.set(doctor.id, { id: appointmentId, reason, person, sample, packageId: pack?.id ?? null });
    if (visit.status === "CONFIRMED") notify("APPOINTMENT_CONFIRMED", "Lịch khám đã được xác nhận", `Lịch khám ${bookingCode} đã được xác nhận.`, "APPOINTMENT", appointmentId, addMinutes(createdAt, 20), "confirmed");
    if (cancelled) notify("APPOINTMENT_CANCELLED", "Lịch khám đã hủy", `Lịch khám ${bookingCode} đã được hủy.`, "APPOINTMENT", appointmentId, cancelledAt!, "cancelled");

    if (done && !draftRecord && daysAgo > 0 && chance(0.45)) {
      const star = (offset: number) => Math.max(1, Math.min(5, Math.round(doctor.quality + offset + (rand() - 0.5) * 1.5 - (chance(0.04) ? 2 : 0))));
      const [doctorRating, serviceRating, facilityRating] = [star(0.15), star(0), star(0)];
      const rating = Math.round(((doctorRating + serviceRating + facilityRating) / 3) * 10) / 10;
      const reviewedAt = new Date(Math.min(addMinutes(finishedAt, int(60, 2 * 1440)).getTime(), Date.now() - 60_000));
      const waiting = daysAgo <= 2 && chance(0.4);
      rows.reviews.push({ appointmentId, doctorId: doctor.id, rating, doctorRating, serviceRating, facilityRating, comment: chance(0.7) ? pick(COMMENTS[Math.round(rating)]) : null, isVisible: !waiting, moderatedAt: waiting ? null : addMinutes(reviewedAt, 30), createdAt: reviewedAt });
    }
  }

  console.log("Đang thay dữ liệu mẫu trong một giao dịch...");
  await prisma.$transaction(async (tx) => {
    const insert = async <T>(label: string, data: T[], write: (batch: T[]) => Promise<unknown>, size = 1500) => {
      for (let index = 0; index < data.length; index += size) await write(data.slice(index, index + size));
      console.log(`  ${label}: ${data.length}`);
    };
    // Xóa bộ cũ. Khung giờ sắp tới của lịch mẫu cũ được trả lại, khung giờ đã qua thì bỏ.
    const oldSlots = (await tx.appointment.findMany({ where: { patient: { email: SAMPLE_EMAIL }, timeSlotId: { not: null } }, select: { timeSlotId: true } })).map((a) => a.timeSlotId!);
    const removed = await tx.appointment.deleteMany({ where: { patient: { email: SAMPLE_EMAIL } } });
    for (let index = 0; index < oldSlots.length; index += 5000) {
      const id = { in: oldSlots.slice(index, index + 5000) };
      await tx.doctorTimeSlot.deleteMany({ where: { id, date: { lt: today } } });
      await tx.doctorTimeSlot.updateMany({ where: { id, status: "BOOKED" }, data: { status: "AVAILABLE", bookedCount: 0 } });
    }
    const removedPatients = await tx.user.deleteMany({ where: { email: SAMPLE_EMAIL, role: "PATIENT" } });
    console.log(`  đã bỏ bộ cũ: ${removed.count} lịch, ${removedPatients.count} người khám`);
    // Khung giờ đã qua, còn trống, trùng chỗ với lịch sắp ghi.
    await tx.doctorTimeSlot.deleteMany({ where: { date: { lt: today, gte: addDays(today, -DAYS_BACK) }, appointments: { none: {} } } });

    await tx.medicine.updateMany({ where: { code: { in: RETIRED_MEDICINE_CODES } }, data: { isActive: false } });
    for (const item of SAMPLE_MEDICINES) {
      const data = { name: item.name, activeIngredient: item.ingredient, strength: item.strength, dosageForm: item.form, unit: item.unit, unitPrice: item.price, note: item.note, isActive: true };
      const created = newMedicines.find((entry) => entry.code === item.code);
      if (!created) {
        await tx.medicine.update({ where: { code: item.code }, data });
        continue;
      }
      await tx.medicine.create({ data: { id: created.id, code: item.code, ...data, minStock: Math.round(created.stock / 10), stockQuantity: created.stock } });
      const batch = await tx.stockBatch.create({ data: { medicineId: created.id, batchNumber: `${item.code.replace("-", "")}A`, expiryDate: addDays(today, int(240, 700)), receivedQuantity: created.stock, quantity: created.stock } });
      await tx.stockMovement.create({ data: { medicineId: created.id, batchId: batch.id, type: "RECEIPT", quantity: created.stock, balanceAfter: created.stock, reason: "Nhập kho ban đầu (dữ liệu mẫu)", actorId: pharmacist.id } });
    }
    console.log(`  thuốc: ${SAMPLE_MEDICINES.length} (mới ${newMedicines.length})`);

    for (const doctor of doctorPlan.updates) await tx.doctorProfile.update({ where: { id: doctor.id }, data: doctor.data });
    await insert("bác sĩ bổ sung (tạo mới)", doctorPlan.users, (data) => tx.user.createMany({ data }));
    await tx.doctorProfile.createMany({ data: doctorPlan.profiles });
    await tx.doctorSchedule.createMany({ data: doctorPlan.schedules });
    await insert("khung giờ sắp tới (bác sĩ mới)", doctorPlan.slots, (data) => tx.doctorTimeSlot.createMany({ data }));
    await insert("người khám", users, (data) => tx.user.createMany({ data }));
    await insert("hồ sơ người khám", profiles, (data) => tx.patientProfile.createMany({ data }));
    await insert("người thân", dependents, (data) => tx.dependentProfile.createMany({ data }));
    await insert("khung giờ đã khám", pastSlots, (data) => tx.doctorTimeSlot.createMany({ data }));
    const booked = await tx.doctorTimeSlot.updateMany({ where: { id: { in: bookedSlotIds }, status: "AVAILABLE" }, data: { status: "BOOKED", bookedCount: 1 } });
    if (booked.count !== bookedSlotIds.length) throw new Error("Có khung giờ vừa được người khác đặt. Chạy lại lệnh.");
    await insert("lịch khám", rows.appointments, (data) => tx.appointment.createMany({ data }));
    for (const link of rows.links) await tx.appointment.update({ where: { id: link.id }, data: { rescheduledFromId: link.from, rescheduledReason: link.reason } });
    await insert("thông tin người được khám", rows.infos, (data) => tx.appointmentPatientInfo.createMany({ data }));
    await insert("hồ sơ khám", rows.records, (data) => tx.medicalRecord.createMany({ data }));
    await insert("kết quả xét nghiệm", rows.labs, (data) => tx.labResult.createMany({ data }));
    await insert("đơn thuốc", rows.prescriptions, (data) => tx.prescription.createMany({ data }));
    await insert("dòng thuốc", rows.drugs, (data) => tx.prescriptionItem.createMany({ data }));
    await insert("hóa đơn", rows.invoices, (data) => tx.invoice.createMany({ data }));
    await insert("dòng hóa đơn", rows.lines, (data) => tx.invoiceItem.createMany({ data }));
    await insert("giao dịch VNPay", rows.payments, (data) => tx.paymentTransaction.createMany({ data }));
    await insert("đánh giá", rows.reviews, (data) => tx.review.createMany({ data }));
    await insert("thông báo", rows.notices, (data) => tx.notification.createMany({ data }));
  }, { maxWait: 20_000, timeout: 900_000 });
  console.log("Hoàn tất.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
