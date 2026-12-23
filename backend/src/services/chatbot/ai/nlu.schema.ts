import { z } from "zod";
import { CHAT_OPERATIONS, CHAT_TIME_PERIODS } from "../chatbot.types.js";
import { ACCOUNT_STATUS_KEYS, isAccountTopic } from "../account/account.topics.js";
import { SCREEN_KEYS, type SubjectKey } from "../language/lexicon.js";

const MISSING_DETAILS = ["DURATION", "SEVERITY", "BODY_PART", "ONSET", "SKIN_CHANGES", "ASSOCIATED_SYMPTOMS"] as const;
type MissingDetail = (typeof MISSING_DETAILS)[number];
const CLEAR_FIELDS = ["department", "package", "doctor", "date", "slot", "symptoms"] as const;
type ClearField = (typeof CLEAR_FIELDS)[number];

const optionalText = z.string().trim().min(1).max(160).optional().nullable();

export const nluResultSchema = z.object({
  operation: z.enum(CHAT_OPERATIONS).catch("UNKNOWN"),
  // Câu có hai yêu cầu ("giá gói tổng quát bao nhiêu, đặt cho tôi sáng mai"): thao tác thứ hai, xử lý sau thao tác chính.
  secondaryOperation: z.enum(CHAT_OPERATIONS).optional().nullable().catch(null),
  entities: z.object({
    departmentName: optionalText,
    packageName: optionalText,
    doctorName: optionalText,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().catch(null),
    timePeriod: z.enum(CHAT_TIME_PERIODS).optional().nullable(),
    // Giờ cụ thể HH:mm; sai dạng thì bỏ (bộ phân tích ngày giờ xác định vẫn chạy song song và được ưu tiên).
    preferredTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable().catch(null),
    // Cách người dùng nhắc tới một lịch hẹn đã đặt: mã đặt lịch hoặc mô tả ("lịch ngày mai", "lịch gần nhất"). Chỉ là gợi ý,
    // máy chủ luôn đối chiếu với lịch của chính tài khoản đang đăng nhập.
    appointmentRef: optionalText.catch(null),
    // Nguồn dữ liệu tài khoản được hỏi (LOOKUP_ACCOUNT); giá trị lạ thì bỏ từng phần tử.
    accountTopics: z.array(z.unknown()).max(12).default([]).catch([]).transform((items) => items.filter(isAccountTopic)),
    accountStatuses: z.array(z.unknown()).max(12).default([]).catch([]).transform((items) => items.filter((item): item is string => (ACCOUNT_STATUS_KEYS as readonly unknown[]).includes(item))),
    // Màn được xin mở (OPEN_SCREEN); không có trong danh sách thì null, máy chủ sẽ nói là chưa có.
    screen: z.enum(SCREEN_KEYS as [SubjectKey, ...SubjectKey[]]).optional().nullable().catch(null),
    symptoms: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
    bodyParts: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
    duration: z.string().trim().min(1).max(80).optional().nullable(),
    severity: z
      .enum(["MILD", "MODERATE", "SEVERE", "UNKNOWN"])
      .optional()
      .nullable(),
    associatedSymptoms: z
      .array(z.string().trim().min(1).max(120))
      .max(10)
      .default([]),
    reason: optionalText,
  }).default({
    accountTopics: [],
    accountStatuses: [],
    symptoms: [],
    bodyParts: [],
    associatedSymptoms: [],
  }),
  triage: z.object({
    summary: z.string().trim().min(1).max(240).optional().nullable(),
    clarificationQuestion: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .optional()
      .nullable(),
    // Mô hình đôi khi trả giá trị lạ; bỏ phần tử không hợp lệ thay vì hỏng cả kết quả phân tích.
    missingDetails: z.array(z.unknown()).max(12).default([]).transform((items) => items.filter((item): item is MissingDetail => (MISSING_DETAILS as readonly unknown[]).includes(item)).slice(0, 6)),
  }).default({ missingDetails: [] }),
  correction: z.object({
    clearFields: z.array(z.unknown()).max(12).default([]).transform((items) => items.filter((item): item is ClearField => (CLEAR_FIELDS as readonly unknown[]).includes(item)).slice(0, 6)),
  }).default({ clearFields: [] }),
  confidence: z.number().min(0).max(1).catch(0.5),
});

export type NLUResult = z.infer<typeof nluResultSchema>;