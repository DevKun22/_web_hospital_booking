import type { FollowUpOffer, PatientDependent, PatientUser } from "@/lib/patient-portal-types";
import type { BookingCatalog, BookingDraft, BookingSelection } from "@/features/booking/model";

// Tự điền từ hồ sơ tài khoản: chỉ điền ô đang trống, không ghi đè điều người dùng đã nhập.
export function buildProfilePrefill(current: BookingDraft, user: PatientUser): Partial<BookingDraft> {
  const profile = user.patientProfile;
  const values: Partial<BookingDraft> = {
    patientName: user.fullName || "",
    patientPhone: user.phone || "",
    patientEmail: user.email || "",
    gender: profile?.gender || "",
    dateOfBirth: profile?.dateOfBirth?.slice(0, 10) || "",
    address: profile?.address || "",
    cccd: profile?.cccd || "",
    healthInsuranceCode: profile?.healthInsuranceCode || "",
    registeredHospital: profile?.registeredHospital || "",
    allergies: profile?.allergies || "",
    medicalHistory: profile?.medicalHistory || "",
    familyHistory: profile?.familyHistory || "",
  };
  const patch: Partial<BookingDraft> = {};

  for (const [key, value] of Object.entries(values) as Array<[keyof BookingDraft, BookingDraft[keyof BookingDraft]]>) {
    if (typeof value === "string" && value.trim() && !String(current[key] || "").trim()) {
      Object.assign(patch, { [key]: value });
    }
  }
  if (profile?.hasBHYT && !current.hasBHYT) patch.hasBHYT = true;
  return patch;
}

// Phần thông tin cá nhân của bản nháp (không gồm ngày, giờ, lý do khám, điều khoản): đặt lại khi đổi người khám.
const blankPerson = (): Partial<BookingDraft> => ({
  patientName: "",
  gender: "",
  dateOfBirth: "",
  address: "",
  cccd: "",
  hasBHYT: false,
  healthInsuranceCode: "",
  registeredHospital: "",
  allergies: "",
  medicalHistory: "",
  familyHistory: "",
  healthConsent: false,
});

// Chọn "Bản thân": thay toàn bộ phần cá nhân bằng hồ sơ tài khoản.
export const buildSelfPatch = (current: BookingDraft, user: PatientUser): Partial<BookingDraft> => {
  const blank = { ...current, ...blankPerson() };
  return { ...blankPerson(), ...buildProfilePrefill(blank, user) };
};

// Chọn một người thân: máy chủ lấy toàn bộ thông tin cá nhân và sức khỏe từ hồ sơ người thân,
// nên ở đây chỉ hiển thị tên, giới tính, ngày sinh; liên hệ (điện thoại, email) vẫn là của tài khoản.
export const buildDependentPatch = (dependent: PatientDependent, user: PatientUser): Partial<BookingDraft> => ({
  ...blankPerson(),
  patientName: dependent.fullName,
  gender: dependent.gender || "",
  dateOfBirth: dependent.dateOfBirth?.slice(0, 10) || "",
  ...(user.phone ? { patientPhone: user.phone } : {}),
  ...(user.email ? { patientEmail: user.email } : {}),
});

export type UrlPrefill = Partial<BookingSelection> & Partial<Pick<BookingDraft, "date" | "timeSlotId" | "timePeriod">> & {
  browseSlots?: boolean;
  continueKun?: boolean;
  /** Người khám của lời hẹn tái khám: rỗng là bản thân, có giá trị là hồ sơ người thân. */
  followUpDependentId?: string;
};

const dateOnly = (value?: string | null) => value?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || "";

// Đọc ?doctorId=&packageId=&departmentId=&date=&timeSlotId= và chỉ nhận giá trị có trong danh mục.
export function resolveUrlPrefill(params: URLSearchParams, catalog: BookingCatalog): UrlPrefill {
  const doctor = catalog.doctors.find((item) => item.id === params.get("doctorId"));
  const pack = catalog.packages.find((item) => item.id === params.get("packageId"));
  const department = catalog.departments.find((item) => item.id === params.get("departmentId"));
  const browseSlots = params.get("browseSlots") === "1";
  const continueKun = !browseSlots && params.get("continueKun") === "1";
  const period = params.get("timePeriod");

  return {
    departmentId: doctor?.department.id || pack?.department?.id || department?.id || "",
    doctorId: continueKun && (
      (params.has("packageId") && !pack) || (pack?.department?.id && doctor?.department.id !== pack.department.id)
    ) ? "" : doctor?.id || "",
    packageId: pack?.id || "",
    date: dateOnly(params.get("date")),
    timeSlotId: params.get("timeSlotId") || "",
    ...(params.get("taiKham") ? { followUpRecordId: params.get("taiKham")!, followUpDependentId: params.get("nguoiThan") || "" } : {}),
    ...(continueKun ? { continueKun } : {}),
    ...(browseSlots ? {
      browseSlots,
      timePeriod: period === "MORNING" || period === "AFTERNOON" || period === "EVENING" ? period : undefined,
    } : {}),
  };
}

/** Liên kết "Đặt lịch tái khám": đúng bác sĩ, đúng người, mở sẵn ngày bác sĩ hẹn (ngày đã qua thì mở từ hôm nay). */
export const followUpHref = (offer: FollowUpOffer, today: string) =>
  `/dat-lich?${new URLSearchParams({
    departmentId: offer.doctor.departmentId,
    doctorId: offer.doctor.id,
    date: offer.date < today ? today : offer.date,
    browseSlots: "1",
    taiKham: offer.recordId,
    ...(offer.dependentProfileId ? { nguoiThan: offer.dependentProfileId } : {}),
  })}`;

/** Có ít nhất một giá trị hợp lệ trong danh mục; URL chỉ chứa mã lạ thì không đổi gì ở phiếu đang soạn. */
export const hasUrlPrefill = (prefill: UrlPrefill) =>
  Boolean(prefill.departmentId || prefill.doctorId || prefill.packageId || prefill.date || prefill.timeSlotId);
