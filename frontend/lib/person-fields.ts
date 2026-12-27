// Quy tắc nhập thông tin cá nhân, giống máy chủ (backend/src/validations/fields.ts) và app (core/formatters/person_fields.dart).
// Mỗi hàm trả câu báo lỗi; chuỗi rỗng là hợp lệ.

/** Số ký tự tối đa của từng loại ô, dùng cho thuộc tính maxLength. */
export const LIMIT = { name: 60, address: 300, hospital: 200, reason: 500, allergies: 2000, clinical: 5000, title: 200, short: 100, note: 1000, description: 5000 } as const;

export const MIN_BIRTH_DATE = "1900-01-01";
export const MAX_ITEM_QUANTITY = 1000;
export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const normalizePersonName = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ");

export const personNameError = (value: string) => {
  const name = normalizePersonName(value);
  if (name.length < 2) return "Họ tên cần ít nhất 2 ký tự.";
  if (name.length > LIMIT.name) return `Họ tên tối đa ${LIMIT.name} ký tự.`;
  if (!/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name)) return "Họ tên chỉ gồm chữ cái, không có số hoặc ký hiệu lạ.";
  if (/(\p{L})\1{3,}/iu.test(name)) return "Họ tên có một chữ lặp quá nhiều lần. Vui lòng xem lại.";
  return "";
};

export const phoneError = (value: string) =>
  /^(0|\+84)[35789]\d{8}$/.test(value.replace(/[\s.-]/g, "")) ? "" : "Số điện thoại di động gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.";

/** Số CCCD không bắt buộc: để trống là hợp lệ. */
export const citizenIdError = (value: string) => {
  const digits = value.replace(/[\s.-]/g, "");
  return !digits || /^0(?:0[1-9]|[1-8]\d|9[0-6])\d{9}$/.test(digits) ? "" : "Số CCCD gồm đúng 12 số, 3 số đầu từ 001 đến 096. Vui lòng xem lại trên thẻ.";
};

export const cleanCitizenId = (value: string) => value.replace(/\D/g, "").slice(0, 12);

export const staffPasswordError = (value: string) =>
  value.length < 8 ? "Mật khẩu cần ít nhất 8 ký tự." : value.length > 72 ? "Mật khẩu tối đa 72 ký tự." : "";

/** Chỉ giữ các ô vừa đổi, để dữ liệu cũ ở ô khác không chặn việc lưu. Các khóa trong `always` luôn được gửi. */
export const changedFields = <T extends Record<string, unknown>>(next: T, before: T, always: Array<keyof T> = []): Partial<T> =>
  Object.fromEntries(Object.entries(next).filter(([key, value]) => always.includes(key) || value !== before[key])) as Partial<T>;
