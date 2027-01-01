import { z } from "zod";
import { LIMIT, optionalText, requiredText } from "./fields.js";
import { withoutSignature } from "../utils/privateFileUrl.js";
import { isAllowedMedicalFileUrl } from "../services/secureMedicalFile.service.js";

const medicalFileUrl = z
  .string()
  .trim()
  .url("Đường dẫn tệp kết quả không hợp lệ")
  .refine(isAllowedMedicalFileUrl, "Tệp kết quả phải được tải lên từ hệ thống")
  .transform(withoutSignature);

export const updateMedicalRecordSchema = z.object({
  symptoms: optionalText("Triệu chứng", LIMIT.clinical),
  diagnosis: optionalText("Chẩn đoán", LIMIT.clinical),
  treatment: optionalText("Hướng điều trị", LIMIT.clinical),
  doctorNotes: optionalText("Ghi chú của bác sĩ", LIMIT.clinical),
  resultPdfUrl: medicalFileUrl.nullable().optional(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày hẹn tái khám không hợp lệ").nullable().optional(),
  followUpNote: optionalText("Lời dặn tái khám", LIMIT.note),
  // Nội dung các ô ngay trước khi người dùng sửa, để máy chủ biết ô đó có vừa bị nơi khác đổi hay không.
  previous: z
    .object({
      symptoms: z.string().nullable(),
      diagnosis: z.string().nullable(),
      treatment: z.string().nullable(),
      doctorNotes: z.string().nullable(),
      resultPdfUrl: z.string().nullable(),
      followUpDate: z.string().nullable(),
      followUpNote: z.string().nullable(),
    })
    .partial()
    .optional(),
});

export const createLabResultSchema = z.object({
  testName: requiredText("Tên xét nghiệm", 2, LIMIT.title),
  resultValue: optionalText("Kết quả", LIMIT.reason),
  unit: optionalText("Đơn vị", 50),
  referenceRange: optionalText("Khoảng tham chiếu", LIMIT.title),
  conclusion: optionalText("Kết luận", LIMIT.note),
  fileUrl: medicalFileUrl.nullable().optional(),
});

export const updateLabResultSchema = createLabResultSchema.partial();
