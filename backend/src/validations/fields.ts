import { z } from "zod";
import { getVietnamNowParts } from "../utils/time.js";

// Câu mặc định khi một quy tắc không tự ghi câu báo lỗi; thiếu nó thì thư viện trả câu tiếng Anh.
z.config({
  customError: (issue) =>
    issue.input === undefined || issue.input === null || issue.input === ""
      ? "Thiếu thông tin bắt buộc."
      : issue.code === "unrecognized_keys"
        ? "Có thông tin không được phép gửi."
        : "Thông tin chưa đúng định dạng.",
});

// Quy tắc nhập liệu dùng chung. Web (frontend/lib/person-fields.ts) và app (core/formatters/person_fields.dart)
// giữ cùng giới hạn và cùng câu báo lỗi; đổi ở đây thì đổi cả hai nơi đó.

/** Số ký tự tối đa của từng loại ô. */
export const LIMIT = {
  name: 60,
  address: 300,
  hospital: 200,
  reason: 500,
  allergies: 2000,
  clinical: 5000,
  title: 200,
  short: 100,
  note: 1000,
  description: 5000,
} as const;

export const MAX_MONEY = 1_000_000_000;
export const MAX_ITEM_QUANTITY = 1000;

export const normalizePersonName = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ");

/** Câu báo lỗi của họ tên; chuỗi rỗng là hợp lệ. */
export const personNameError = (name: string) => {
  if (name.length < 2) return "Họ tên cần ít nhất 2 ký tự.";
  if (name.length > LIMIT.name) return `Họ tên tối đa ${LIMIT.name} ký tự.`;
  if (!/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name)) return "Họ tên chỉ gồm chữ cái, không có số hoặc ký hiệu lạ.";
  if (/(\p{L})\1{3,}/iu.test(name)) return "Họ tên có một chữ lặp quá nhiều lần. Vui lòng xem lại.";
  return "";
};

export const personNameField = z
  .string("Vui lòng nhập họ tên.")
  .max(1000, `Họ tên tối đa ${LIMIT.name} ký tự.`)
  .transform(normalizePersonName)
  .superRefine((name, ctx) => {
    const message = personNameError(name);
    if (message) ctx.addIssue({ code: "custom", message });
  });

// Số di động có 10 số từ khi Bộ TT&TT chuyển các mã mạng 11 số sang 10 số (Quyết định 798/QĐ-BTTTT năm 2018).
export const PHONE_MESSAGE = "Số điện thoại di động gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.";
/** Bỏ khoảng trắng, dấu chấm, gạch nối người dùng gõ xen giữa các số. */
export const compactDigits = (value: string) => value.replace(/[\s.-]/g, "");
export const isMobilePhone = (value: string) => /^(0|\+84)[35789]\d{8}$/.test(value);
export const phoneField = z
  .string(PHONE_MESSAGE)
  .transform(compactDigits)
  .refine(isMobilePhone, PHONE_MESSAGE);

// Số định danh cá nhân 12 số, 3 số đầu là mã tỉnh nơi đăng ký khai sinh (001 đến 096).
export const isCitizenId = (value: string) => /^0(?:0[1-9]|[1-8]\d|9[0-6])\d{9}$/.test(value);
export const CITIZEN_ID_MESSAGE = "Số CCCD gồm đúng 12 số, 3 số đầu từ 001 đến 096. Vui lòng xem lại trên thẻ.";
export const citizenIdField = z
  .string()
  .transform((value) => compactDigits(value) || null)
  .refine((value) => value === null || isCitizenId(value), CITIZEN_ID_MESSAGE)
  .nullable()
  .optional();

export const birthDateField = z
  .string()
  .date("Ngày sinh không có thật.")
  .refine((value) => value >= "1900-01-01", "Ngày sinh phải từ năm 1900 trở đi.")
  .refine((value) => value < getVietnamNowParts().date, "Ngày sinh phải trước ngày hôm nay.")
  .nullable()
  .optional();

export const BLOOD_TYPE_MESSAGE = "Chọn nhóm máu A, B, AB hoặc O.";
export const bloodTypeField = z
  .string()
  .trim()
  .regex(/^(?:A|B|AB|O)[+-]?$/, BLOOD_TYPE_MESSAGE)
  .nullable()
  .optional();

const HEIGHT_MESSAGE = "Chiều cao từ 30 đến 250 cm.";
const WEIGHT_MESSAGE = "Cân nặng từ 1 đến 300 kg.";
export const heightField = z.number().min(30, HEIGHT_MESSAGE).max(250, HEIGHT_MESSAGE).nullable().optional();
export const weightField = z.number().min(1, WEIGHT_MESSAGE).max(300, WEIGHT_MESSAGE).nullable().optional();

/** Ô chữ không bắt buộc, có giới hạn độ dài. */
export const optionalText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} tối đa ${max.toLocaleString("vi-VN")} ký tự.`).nullable().optional();

/** Ô chữ bắt buộc, có độ dài tối thiểu và tối đa. */
export const requiredText = (label: string, min: number, max: number) =>
  z
    .string(`Vui lòng nhập ${label.toLowerCase()}.`)
    .trim()
    .min(min, min === 1 ? `Vui lòng nhập ${label.toLowerCase()}.` : `${label} cần ít nhất ${min} ký tự.`)
    .max(max, `${label} tối đa ${max.toLocaleString("vi-VN")} ký tự.`);

export const moneyField = (label: string) =>
  z.number().int().min(0, `${label} không được âm.`).max(MAX_MONEY, `${label} tối đa 1 tỷ đồng.`);

export const staffPasswordField = z
  .string("Vui lòng nhập mật khẩu.")
  .min(8, "Mật khẩu cần ít nhất 8 ký tự.")
  .max(72, "Mật khẩu tối đa 72 ký tự.");
