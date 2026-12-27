// Thẻ BHYT, dị ứng, tiền sử và mức đầy đủ của hồ sơ: dùng chung cho hồ sơ bản thân và người thân, giống app.

// Phải khớp HEALTH_CONSENT_VERSION ở backend/src/services/appointment/appointment.shared.ts.
export const HEALTH_CONSENT_VERSION = "2026-11";

export const NO_HEALTH_ISSUE = "Không có";

// Cùng cách hiểu với cảnh báo dị ứng ở máy chủ (backend/src/utils/allergy.ts).
const NONE = /^(không|khong|ko|không có|khong co|chưa có|chưa ghi nhận|không ghi nhận|không dị ứng|không có dị ứng|không bị dị ứng|none|no|-+)[.\s]*$/iu;

export const declaresNone = (value: string) => NONE.test(value.normalize("NFC").trim());

export const HEALTH_FIELDS = [
  { key: "allergies", title: "Dị ứng", question: "Dị ứng với gì?", hint: "Ghi tên thuốc hoặc thức ăn, và biểu hiện" },
  { key: "medicalHistory", title: "Tiền sử bệnh", question: "Đã hoặc đang điều trị gì?", hint: "Ghi tên bệnh, từ khi nào và thuốc đang dùng" },
  { key: "familyHistory", title: "Tiền sử gia đình", question: "Người nhà từng mắc bệnh gì?", hint: "Ghi ai trong nhà và tên bệnh" },
] as const;

export type HealthDraft = { allergies: string; medicalHistory: string; familyHistory: string };

/** Có nội dung mới hoặc đổi thì mới cần đồng ý; xóa nội dung thì không. */
export const changesHealth = (draft: HealthDraft, saved: HealthDraft) =>
  HEALTH_FIELDS.some(({ key }) => draft[key].trim() !== "" && draft[key].trim() !== saved[key].trim());

/** Hai mục cần có trước khi đặt lịch cho người thân. */
export const missingPersonInfo = (person: { dateOfBirth?: string | null; gender?: string | null }) => [
  ...(person.dateOfBirth ? [] : ["ngày sinh"]),
  ...(person.gender ? [] : ["giới tính"]),
];
