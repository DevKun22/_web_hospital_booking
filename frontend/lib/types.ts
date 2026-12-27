import type { InsuranceStatus } from "./health-insurance";
export type DashboardRole = "ADMIN" | "STAFF" | "DOCTOR" | "PHARMACIST";

export type DashboardUser = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: DashboardRole;
  avatar: string | null;
  // Mã quyền hiện hành của vai trò (từ ma trận phân quyền); chỉ có ở /auth/dashboard/me.
  permissions?: string[];
  // Tài khoản do quản trị tạo hoặc đặt lại mật khẩu phải tự đổi mật khẩu trước khi làm việc.
  mustChangePassword?: boolean;
  isActive?: boolean;
  isEmailVerified?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

/** Cơ sở khám (chi nhánh). Cơ sở mặc định nhận ca làm việc mới khi không chọn cơ sở. */
export type Facility = {
  id: string;
  name: string;
  slug: string;
  address: string;
  phone: string | null;
  workingHours: string | null;
  mapUrl: string | null;
  isDefault: boolean;
  isActive?: boolean;
  _count?: { schedules: number; timeSlots: number; appointments: number };
};

export type FacilityBrief = { id: string; name: string; address: string; phone?: string | null };

export type ContentSection = { title: string; body: string };
export type TimelineEntry = { period: string; place: string; role?: string };
export type FaqEntry = { question: string; answer: string };

export type Department = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  /** Mục giới thiệu theo tiêu đề; trang công khai dựng thành các đề mục. */
  sections: ContentSection[];
  contentReviewerName: string | null;
  contentUpdatedAt: string | null;
  image: string | null;
  symptomKeywords: string[];
  triageDescription: string | null;
  isTriageFallback: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count: {
    doctors: number;
    appointments: number;
  };
};

export type DoctorProfile = {
  id: string;
  slug: string;
  title: string | null;
  bio: string | null;
  motto: string | null;
  careerTimeline: TimelineEntry[];
  memberships: string[];
  expertise: string[];
  profileReviewerName: string | null;
  profileUpdatedAt: string | null;
  /** Có giá trị khi bác sĩ đã gửi bản chỉnh sửa đang chờ quản trị duyệt. */
  profileDraftAt: string | null;
  /** Lịch khám theo tuần (chỉ trang chi tiết công khai). dayOfWeek: 0 là Chủ nhật. */
  schedules?: { dayOfWeek: number; startTime: string; endTime: string; facility: { id: string; name: string; address: string } | null }[];
  specialization: string | null;
  experience: number | null;
  consultationFee: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    avatar: string | null;
    isActive: boolean;
  };
  department: {
    id: string;
    name: string;
    slug: string | null;
    isActive: boolean;
  };
  _count: {
    appointments: number;
    schedules: number;
    timeSlots: number;
  };
  reviewSummary?: {
    count: number;
    averageRating: number;
    averageDoctorRating: number;
    averageServiceRating: number;
    averageFacilityRating: number;
  };
  todayAvailableSlots?: {
    id: string;
    startTime: string;
    endTime: string;
  }[];
  nextAvailableSlot?: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
  } | null;
  publicReviews?: {
    id: string;
    rating: number;
    doctorRating: number;
    serviceRating: number;
    facilityRating: number;
    comment: string | null;
    createdAt: string;
  }[];
};

export type PackageItem = {
  id: string;
  packageId: string;
  name: string;
  description: string | null;
  price: number;
  included: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
};

export type MedicalPackage = {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  departmentId: string | null;
  department: {
    id: string;
    name: string;
    slug: string | null;
    isActive: boolean;
  } | null;
  basePrice: number;
  serviceFee: number;
  /** Tổng tiền của các hạng mục được bao gồm, không phải số lượng hạng mục. */
  includedItemsTotal?: number;
  finalPrice: number;
  summary: string | null;
  note: string | null;
  audience: string[];
  resultTime: string | null;
  faq: FaqEntry[];
  /** Ảnh đại diện gói khám; backend chưa trả trường này nên luôn là tùy chọn. */
  image?: string | null;
  isPopular: boolean;
  isBHYTSupport: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  items: PackageItem[];
  _count: {
    appointments: number;
  };
};

export type DoctorSchedule = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDuration: number;
  isActive: boolean;
  /** Cơ sở của ca (null: cơ sở mặc định). */
  facilityId?: string | null;
  facility?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  doctor: {
    id: string;
    userId: string;
    title: string | null;
    specialization: string | null;
    user: {
      fullName: string;
      avatar: string | null;
    };
    department: {
      id: string;
      name: string;
      slug: string | null;
    };
  };
};

export type TimeSlotStatus = "AVAILABLE" | "BOOKED" | "LOCKED" | "CANCELLED";

export type DoctorTimeSlot = {
  /** Khung giờ đã qua (máy chủ tính). */
  isPast?: boolean;
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: TimeSlotStatus;
  lockReason: string | null;
  createdAt: string;
  updatedAt: string;
  appointment: {
    id: string;
    bookingCode: string;
    status: string;
    patientName: string | null;
  } | null;
  doctor: DoctorSchedule["doctor"];
};

export type ScheduleChangeRequestType =
  | "CREATE_WEEKLY_SCHEDULE"
  | "UPDATE_WEEKLY_SCHEDULE"
  | "DEACTIVATE_WEEKLY_SCHEDULE";
export type ScheduleChangeRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED";

export type ScheduleChangeRequest = {
  id: string;
  type: ScheduleChangeRequestType;
  status: ScheduleChangeRequestStatus;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDuration: number;
  isActive: boolean;
  effectiveFrom: string;
  reason: string;
  reviewerNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  schedule: Pick<
    DoctorSchedule,
    "id" | "dayOfWeek" | "startTime" | "endTime" | "isActive"
  > | null;
  doctor: Pick<DoctorSchedule["doctor"], "id" | "title"> & {
    user: Pick<DoctorSchedule["doctor"]["user"], "fullName" | "avatar">;
    department: Pick<DoctorSchedule["doctor"]["department"], "id" | "name">;
  };
  requestedBy: { id: string; fullName: string };
  reviewedBy: { id: string; fullName: string } | null;
};
export type AppointmentStatus =
  | "PENDING_OTP"
  | "PENDING_CONFIRM"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "RESCHEDULED"
  | "CANCELLED_BY_PATIENT"
  | "CANCELLED_BY_DOCTOR"
  | "CANCELLED_BY_ADMIN"
  | "NO_SHOW";

export type Appointment = {
  id: string;
  bookingCode: string;
  /** Nơi khám (null hoặc thiếu: cơ sở mặc định). */
  facility?: FacilityBrief | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  reason: string | null;
  patientName: string;
  patientPhone: string;
  patientEmail: string | null;
  patientGender: "MALE" | "FEMALE" | "OTHER" | null;
  patientDateOfBirth: string | null;
  patientAddress: string | null;
  patientCccd: string | null;
  hasBHYT: boolean;
  healthInsuranceCode: string | null;
  registeredHospital: string | null;
  /** Kết quả đối chiếu thẻ BHYT tại quầy; chỉ thẻ đã đối chiếu mới được giảm trừ. */
  insuranceStatus?: InsuranceStatus;
  insuranceCheckedAt?: string | null;
  insuranceCheckedByName?: string | null;
  insuranceValidUntil?: string | null;
  insuranceRejectReason?: string | null;
  /** Mức hưởng ghi trong mã thẻ (%), null khi mã không ghi. */
  insuranceCoverageRate?: number | null;
  allergies: string | null;
  /** Nhóm theo thời gian do máy chủ tính: còn chờ khám, đã quá giờ, đã đóng. */
  timeGroup?: "UPCOMING" | "OVERDUE" | "UNCLOSED" | "DONE" | "NO_SHOW" | "MOVED" | "CANCELLED";
  /** Chỉ có giá trị khi khai dị ứng thật (không phải "Không"), dùng để cảnh báo. */
  allergyAlert?: string | null;
  medicalHistory: string | null;
  familyHistory: string | null;
  estimatedPrice: number;
  serviceFee: number;
  bhytDiscount: number;
  finalAmount: number;
  confirmedAt: string | null;
  cancelledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  patient: {
    id: string;
    fullName: string;
    phone: string | null;
    email: string;
    isEmailVerified: boolean;
  };
  doctor: {
    id: string;
    title: string | null;
    specialization: string | null;
    consultationFee: number;
    user: {
      fullName: string;
      avatar: string | null;
    };
  };
  department: {
    id: string;
    name: string;
    slug: string | null;
  };
  package: {
    id: string;
    name: string;
    slug: string | null;
    basePrice: number;
    serviceFee: number;
  } | null;
  timeSlot: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    status: string;
  } | null;
  invoice: PublicAppointmentInvoice | null;
};

export type InvoiceStatus = "UNPAID" | "PAID" | "CANCELLED" | "REFUNDED";
export type InvoiceItemType =
  | "CONSULTATION"
  | "PACKAGE"
  | "SERVICE_FEE"
  | "MEDICINE"
  | "OTHER";
export type InvoiceItem = {
  id: string;
  type: InvoiceItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  sortOrder: number;
  prescriptionCode?: string | null;
  prescriptionCancelled?: boolean;
  refundPending?: boolean;
  refundedAt?: string | null;
};
export type PaymentMethod =
  | "CASH"
  | "CARD"
  | "BANK_TRANSFER"
  | "VNPAY"
  | "OTHER";
export type PaymentProvider = "VNPAY";
export type PaymentTransactionStatus =
  | "PENDING"
  | "SUCCESS"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";
export type InsuranceRouteType =
  | "RIGHT_ROUTE"
  | "WRONG_ROUTE"
  | "REFERRAL"
  | "EMERGENCY"
  | "SERVICE";

export type PublicInvoicePaymentTransaction = {
  id: string;
  provider: PaymentProvider;
  status: PaymentTransactionStatus;
  amount: number;
  transactionCode: string;
  paymentUrl: string | null;
  paidAt: string | null;
  expiredAt: string;
  createdAt: string;
  updatedAt: string;
};

export type PublicAppointmentInvoice = {
  id: string;
  invoiceCode: string;
  barcode: string;
  totalAmount: number;
  bhytDiscount: number;
  finalAmount: number;
  insuranceEligibleAmount: number;
  insuranceCoverageRate: number;
  insuranceRouteType: InsuranceRouteType | null;
  insuranceNote: string | null;
  status: InvoiceStatus;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  paidAt: string | null;
  refundReason: string | null;
  refundReference: string | null;
  refundedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: InvoiceItem[];
  paymentTransactions: PublicInvoicePaymentTransaction[];
};

export type PaymentTransaction = PublicInvoicePaymentTransaction & {
  providerOrderId: string | null;
  rawResponse: unknown;
  invoice: {
    id: string;
    invoiceCode: string;
    barcode: string;
    totalAmount: number;
    bhytDiscount: number;
    finalAmount: number;
    insuranceEligibleAmount: number;
    insuranceCoverageRate: number;
    insuranceRouteType: InsuranceRouteType | null;
    insuranceNote: string | null;
    status: InvoiceStatus;
    paymentMethod: PaymentMethod | null;
    paidAt: string | null;
    appointment: {
      id: string;
      bookingCode: string;
      patientName: string;
      patientPhone: string;
    };
  };
};

export type Invoice = {
  id: string;
  invoiceCode: string;
  barcode: string;
  totalAmount: number;
  bhytDiscount: number;
  finalAmount: number;
  insuranceEligibleAmount: number;
  insuranceCoverageRate: number;
  insuranceRouteType: InsuranceRouteType | null;
  insuranceNote: string | null;
  status: InvoiceStatus;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  paidAt: string | null;
  refundReason: string | null;
  refundReference: string | null;
  refundedAt: string | null;
  // Tổng tiền thuốc đã hoàn một phần (hóa đơn vẫn đã thanh toán).
  refundedAmount?: number;
  createdAt: string;
  updatedAt: string;
  /** Còn phải thu, kể cả hóa đơn bổ sung. */
  amountDue?: number;
  /** Tiền thuốc đã thu đang chờ hoàn. */
  refundPendingAmount?: number;
  /** Yêu cầu hoàn toàn bộ đã gửi VNPay, chưa có kết quả. */
  refundInProgress?: { amount: number; requestedAt: string | null; note: string } | null;
  items: InvoiceItem[];
  // Hóa đơn bổ sung tiền thuốc (đơn phát hành sau khi hóa đơn chính đã thanh toán), thu tại quầy.
  supplements?: Array<{
    id: string;
    supplementCode: string;
    amount: number;
    status: "UNPAID" | "PAID" | "CANCELLED";
    paymentMethod: PaymentMethod | null;
    paymentReference: string | null;
    paidAt: string | null;
    createdAt: string;
    items: Array<{ id: string; description: string; quantity: number; unitPrice: number; amount: number; refundedAt?: string | null; prescriptionCode?: string | null; prescriptionCancelled?: boolean; refundPending?: boolean }>;
  }>;
  paymentTransactions: Array<{
    id: string;
    provider: PaymentProvider;
    status: PaymentTransactionStatus;
    amount: number;
    transactionCode: string;
    providerOrderId: string | null;
    paidAt: string | null;
    expiredAt: string;
    createdAt: string;
    updatedAt: string;
  }>;
  patient: {
    id: string;
    fullName: string;
    phone: string | null;
    email: string | null;
  };
  appointment: {
    id: string;
    bookingCode: string;
    appointmentDate: string;
    startTime: string;
    endTime: string;
    status: AppointmentStatus;
    patientName: string;
    patientPhone: string;
    patientEmail: string | null;
    estimatedPrice: number;
    serviceFee: number;
    bhytDiscount: number;
    finalAmount: number;
    package: {
      id: string;
      name: string;
      slug: string | null;
      isBHYTSupport?: boolean;
    } | null;
    doctor: Appointment["doctor"];
    department: Appointment["department"];
  };
};

export type MedicalResultStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type LabResult = {
  id: string;
  medicalRecordId: string;
  testName: string;
  resultValue: string | null;
  unit: string | null;
  referenceRange: string | null;
  conclusion: string | null;
  fileUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PrescriptionSummary = {
  id: string;
  prescriptionCode: string;
  status: "DRAFT" | "ISSUED" | "CANCELLED";
  note: string | null;
  issuedAt: string | null;
  cancelledAt: string | null;
  items: unknown[];
};

export type PrescriptionStatus = "DRAFT" | "ISSUED" | "CANCELLED";

// Mức khả dụng bác sĩ được thấy khi kê đơn: không có số tồn, giá hay lô.
export type MedicineAvailability = "IN_STOCK" | "LOW" | "OUT";

export type MedicineOption = {
  id: string;
  code: string;
  name: string;
  activeIngredient: string | null;
  strength: string | null;
  dosageForm: string | null;
  unit: string;
  availability: MedicineAvailability;
};

export type PrescriptionItem = {
  id: string;
  prescriptionId: string;
  // Gắn thuốc trong danh mục kho; null là thuốc ngoài danh mục (người khám tự mua).
  medicineId: string | null;
  // Có khi dòng gắn thuốc kho: mức khả dụng và cờ số lượng kê vượt khả năng cấp.
  availability?: { level: MedicineAvailability; short: boolean } | null;
  // Kết quả xử lý dòng khi dược sĩ cấp.
  fulfillmentStatus?: "PENDING" | "DISPENSED" | "OUTSIDE" | "OUT_OF_STOCK";
  fulfillmentNote?: string | null;
  medicineName: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  quantity: number | null;
  unit: string | null;
  instruction: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type Prescription = {
  id: string;
  prescriptionCode: string;
  status: PrescriptionStatus;
  note: string | null;
  issuedAt: string | null;
  // Trạng thái cấp thuốc của dược sĩ; đơn đã cấp thì bác sĩ không đổi dòng thuốc được nữa.
  dispenseStatus?: "NOT_DISPENSED" | "DISPENSED";
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  patient: {
    id: string;
    fullName: string;
    phone: string | null;
    email: string | null;
  };
  doctor: MedicalRecord["doctor"];
  appointment: MedicalRecord["appointment"];
  medicalRecord: {
    id: string;
    recordCode: string;
    status: MedicalResultStatus;
    diagnosis: string | null;
    treatment: string | null;
  };
  items: PrescriptionItem[];
};

/** Phần hồ sơ còn thiếu trước khi khám xong hoặc công bố, do máy chủ xét. */
export type RecordGap = "CONCLUSION" | "DRAFT_PRESCRIPTION";

export type MedicalRecord = {
  id: string;
  recordCode: string;
  symptoms: string | null;
  diagnosis: string | null;
  treatment: string | null;
  doctorNotes: string | null;
  status: MedicalResultStatus;
  resultPdfUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  patient: {
    id: string;
    fullName: string;
    phone: string | null;
    email: string | null;
  };
  doctor: {
    id: string;
    userId: string;
    title: string | null;
    specialization: string | null;
    user: {
      fullName: string;
      avatar: string | null;
    };
    department: {
      id: string;
      name: string;
      slug: string | null;
    };
  };
  appointment: {
    id: string;
    bookingCode: string;
    appointmentDate: string;
    startTime: string;
    endTime: string;
    status: AppointmentStatus;
    patientName: string;
    patientPhone: string;
    reason: string | null;
  };
  labResults: LabResult[];
  // Một hồ sơ khám có thể có nhiều đơn: đơn chính và các đơn bổ sung, theo thứ tự tạo.
  prescriptions: PrescriptionSummary[];
  gaps: RecordGap[];
  // false khi người xem không có quyền xem đơn thuốc: máy chủ bỏ đơn khỏi phản hồi (khác với hồ sơ thật sự chưa có đơn).
  prescriptionAccess?: boolean;
};

export type ChatbotRuntimeValue = {
  aiEnabled: boolean;
  fallbackEnabled: boolean;
  faqEnabled: boolean;
  model: string;
  maxSuggestedActions: number;
  sessionExpiresDays: number;
};

export type ChatbotSettings = {
  id: string;
  key: string;
  value: ChatbotRuntimeValue;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ChatbotParticipant = {
  id: string;
  fullName: string;
  phone: string | null;
  role: DashboardRole;
} | null;

export type ChatbotReviewView = "todo" | "disliked" | "no_information" | "ai_error" | "rule" | "resolved" | "all";

export type ChatbotLog = {
  id: string;
  sessionId: string | null;
  message: string;
  response: string;
  intent: string | null;
  feedback: "HELPFUL" | "NOT_HELPFUL" | null;
  feedbackReason: string | null;
  noInformation: boolean;
  /** Bước nghi sai, máy chủ suy từ nhật ký; null khi không có dấu hiệu lỗi. */
  cause: "MISSING_INFO" | "WRONG_INFO" | "MISUNDERSTOOD" | "AI_ERROR" | "OFF_ANSWER" | null;
  resolution: "ANSWERED" | "RULE" | "NO_ACTION" | null;
  resolvedAt: string | null;
  createdAt: string;
  user: ChatbotParticipant;
  /** Chỉ có khi đọc cả phiên. */
  sources?: { id: string; sourceType: string; title: string }[];
};

export type ChatbotLogList = ListResult<ChatbotLog> & {
  counts: Record<ChatbotReviewView, number>;
  rating: { helpful: number; notHelpful: number };
};

export type ChatbotSessionDetail = {
  id: string;
  isActive: boolean;
  createdAt: string;
  user: ChatbotParticipant;
  logs: ChatbotLog[];
};

export type ChatBookingDraft = {
  departmentId?: string;
  departmentSlug?: string;
  packageId?: string;
  packageSlug?: string;
  serviceMode?: "DOCTOR_ONLY" | "PACKAGE";
  doctorId?: string;
  date?: string;
  timeSlotId?: string;
  timePeriod?: "MORNING" | "AFTERNOON" | "EVENING";
  symptoms?: string[];
  bodyParts?: string[];
  symptomDuration?: string;
  symptomSeverity?: "MILD" | "MODERATE" | "SEVERE" | "UNKNOWN";
  associatedSymptoms?: string[];
  triageLastQuestion?: string;
  /** Chủ đề Kun vừa nói tới (bác sĩ, khoa, gói), máy chủ dùng để hiểu "bác sĩ này", "gói đó". */
  focus?: { type: "doctor" | "department" | "package"; id: string; name: string; departmentId?: string };
  reason?: string;
};

export type ChatbotSuggestedAction = {
  type: string;
  label: string;
  payload: Record<string, unknown>;
};

/** Điểm đánh giá công khai; chưa có đánh giá thì máy chủ không gửi. */
export type ChatbotRating = { average: number; count: number };

export type ChatbotResultItem =
  | {
      type: "department";
      id: string;
      name: string;
      slug?: string | null;
      description?: string | null;
      image?: string | null;
      doctorCount?: number;
      packageCount?: number;
      minFee?: number | null;
      rating?: ChatbotRating | null;
    }
  | {
      type: "package";
      id: string;
      name: string;
      slug?: string | null;
      departmentId?: string | null;
      departmentName?: string | null;
      summary?: string | null;
      image?: string | null;
      itemCount?: number;
      resultTime?: string | null;
      supportsInsurance?: boolean;
      finalPrice: number;
    }
  | {
      type: "doctor";
      id: string;
      fullName: string;
      title?: string | null;
      specialization?: string | null;
      slug?: string | null;
      avatar?: string | null;
      experience?: number | null;
      expertise?: string[];
      rating?: ChatbotRating | null;
      departmentId: string;
      departmentName: string;
      consultationFee: number;
    }
  | {
      type: "article";
      id: string;
      name: string;
      slug: string;
      category?: string | null;
      publishedAt?: string | null;
      reviewerName?: string | null;
      departmentName?: string | null;
      image?: string | null;
    }
  | {
      /** Lịch hẹn của chính người đang đăng nhập (chỉ trường cần để nhận ra lịch). */
      type: "appointment";
      id: string;
      bookingCode: string;
      date: string;
      startTime: string;
      endTime: string;
      status: string;
      doctorName: string | null;
      departmentName: string | null;
      canCancel: boolean;
      activeUntil?: string | null;
      cancelDeadline: string | null;
    }
  | {
      /** Một mục trong tài khoản (hóa đơn, đơn thuốc...); mở đúng trang chi tiết theo kind và id. */
      type: "record";
      id: string;
      kind: "appointment" | "invoice" | "prescription" | "medical_record" | "notification";
      title: string;
      subtitle: string;
      statusLabel?: string;
      tone?: "TODO" | "UPCOMING" | "DONE" | "CANCELLED";
    }
  | {
      type: "slot";
      id: string;
      doctorId: string;
      doctorName?: string;
      departmentId?: string;
      departmentName?: string;
      date: string;
      startTime: string;
      endTime: string;
      avatar?: string | null;
      experience?: number | null;
      rating?: ChatbotRating | null;
      consultationFee?: number;
    };

export type ChatbotResultGroup = {
  type: "departments" | "packages" | "doctors" | "slots" | "appointments" | "records" | "articles";
  title: string;
  description?: string;
  scopeLabel?: string;
  /** Độ dài chung của các khung giờ (phút); có thì nút chỉ ghi giờ bắt đầu. */
  slotMinutes?: number;
  items: ChatbotResultItem[];
  total: number;
  limit: number;
  /** Nhãn và phần cần mở sẵn của trang danh sách, do máy chủ khai báo. */
  viewAll?: { label: string; tab?: string; departmentId?: string };
};
export type ChatbotResponseSource = "SYSTEM" | "FAQ" | "AI" | "FALLBACK" | "EMERGENCY";

/** Nguồn tri thức mà câu trả lời dựa vào; `url` là trang gốc trên website (null nếu không có trang riêng). */
export type ChatbotSource = {
  id: string;
  type: "FAQ" | "DEPARTMENT" | "DOCTOR" | "PACKAGE" | "POLICY" | "SITE" | "ARTICLE";
  title: string;
  url: string | null;
  /** Người duyệt nội dung và ngày cập nhật (ISO); chỉ có với nguồn là nội dung được duyệt (chuyên khoa, bác sĩ, bài viết). */
  reviewedBy?: string | null;
  updatedAt?: string;
};

/** Các lựa chọn đang giữ trong bản nháp đặt lịch, kèm tên để hiển thị. */
export type ChatbotDraftSummary = {
  department?: { id: string; name: string };
  package?: { id: string; name: string; price: number };
  doctor?: { id: string; name: string; departmentName: string; fee: number };
  slot?: { id: string; date: string; startTime: string; endTime: string };
  date?: string;
};

export type ChatbotMessageResponse = {
  contractVersion?: 2;
  /** Mã vết của lượt trả lời, để nhân viên tra cứu khi người dùng báo lỗi. */
  traceId?: string;
  sessionId: string;
  /** Thao tác đang chờ xác nhận (hủy lịch) và hạn của nó. */
  pendingAction?: { type: "CANCEL_APPOINTMENT"; expiresAt: string } | null;
  source: ChatbotResponseSource;
  reply: string;
  intent: string;
  state: string;
  nextStep: string;
  confidence: number;
  draft: ChatBookingDraft;
  draftSummary?: ChatbotDraftSummary;
  results?: ChatbotResultGroup[];
  sources?: ChatbotSource[];
  suggestedActions: ChatbotSuggestedAction[];
  /** Mã câu trả lời để gửi phản hồi; vắng khi máy chủ không ghi được nhật ký. */
  messageId?: string;
};

export type StatisticsRange = {
  from: string;
  to: string;
};

export type StatisticsAppointmentSummary = Pick<
  Appointment,
  | "id"
  | "bookingCode"
  | "appointmentDate"
  | "startTime"
  | "endTime"
  | "status"
  | "patientName"
  | "patientPhone"
> & {
  doctor: {
    title: string | null;
    user: {
      fullName: string;
    };
  };
  department: {
    name: string;
  };
};

export type DashboardStatisticsOverview = {
  range: StatisticsRange;
  metrics: {
    totalAppointments: number;
    pendingConfirmAppointments: number;
    todayAppointments: number;
    completedAppointments: number;
    cancelledAppointments: number;
    newPatients: number;
    unpaidInvoices: number;
    completedWithoutInvoiceAppointments: number;
    collectedAmount: number;
    refundedAmount: number;
    netAmount: number;
  };
  latestAppointments: StatisticsAppointmentSummary[];
};

export type DashboardAppointmentStatistics = {
  range: StatisticsRange;
  metrics: {
    total: number;
  };
  byStatus: { value: AppointmentStatus; count: number }[];
  daily: {
    date: string;
    total: number;
    completed: number;
    cancelled: number;
  }[];
};

export type DashboardRevenueStatistics = {
  range: StatisticsRange;
  metrics: {
    collectedAmount: number;
    refundedAmount: number;
    netAmount: number;
    invoiceCount: number;
  };
  byStatus: { status: InvoiceStatus; count: number; amount: number }[];
  byPaymentMethod: {
    paymentMethod: PaymentMethod;
    count: number;
    amount: number;
  }[];
  daily: {
    date: string;
    collectedAmount: number;
    refundedAmount: number;
    netAmount: number;
  }[];
};

export type DashboardDoctorStatistics = {
  range: StatisticsRange;
  items: {
    doctor: Pick<DoctorProfile, "id" | "title" | "specialization"> & {
      user: {
        fullName: string;
        avatar: string | null;
      };
      department: {
        id: string;
        name: string;
        slug: string | null;
      };
    };
    appointmentCount: number;
    slots: { status: TimeSlotStatus; count: number }[];
  }[];
};

export type DashboardDepartmentStatistics = {
  range: StatisticsRange;
  items: {
    department: {
      id: string;
      name: string;
      slug: string | null;
      isActive: boolean;
      _count: {
        doctors: number;
        packages: number;
      };
    } | null;
    appointmentCount: number;
    estimatedAmount: number;
  }[];
  activeDepartments: number;
  totalDepartments: number;
};

export type ListResult<T> = {
  items: T[];
  pagination: Pagination;
};

export type MediaAsset = {
  id: string;
  url: string;
  publicId: string;
  folder: string;
  mimeType: string | null;
  format: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  ownerType: string | null;
  ownerId: string | null;
  isUsed: boolean;
  uploadedById: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SiteSettingsValue = {
  hospitalName: string | null;
  logo: string | null;
  favicon: string | null;
  hotline: string | null;
  emergencyHotline: string | null;
  email: string | null;
  address: string | null;
  workingHours: string | null;
  mapUrl: string | null;
  socialLinks: Record<string, string>;
};

export type SiteSettingsRecord = {
  id: string;
  key: string;
  value: SiteSettingsValue;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type HomePageSectionConfig = {
  enabled: boolean;
  eyebrow: string;
  title: string;
  description: string;
  limit: number;
};

export type HomePageConfigValue = {
  listPageSize: number;
  announcement: {
    enabled: boolean;
    label: string;
    message: string;
    ctaLabel: string;
    ctaHref: string;
    startAt: string | null;
    endAt: string | null;
  };
  sections: {
    serviceHub: { enabled: boolean };
    departments: HomePageSectionConfig;
    doctors: HomePageSectionConfig;
    packages: HomePageSectionConfig;
    articles: HomePageSectionConfig;
  };
};

export type HomePageConfigRecord = Omit<SiteSettingsRecord, "value"> & {
  value: HomePageConfigValue;
};

/** Banner đang được chiếu ở trang chủ. `linkLabel` là chữ trên nút, máy chủ đặt theo nơi sẽ mở. */
export type Banner = {
  id: string;
  title: string;
  subtitle: string | null;
  image: string;
  linkUrl: string | null;
  linkLabel: string | null;
};

export type DashboardBanner = Omit<Banner, "linkLabel"> & {
  isActive: boolean;
  startAt: string | null;
  endAt: string | null;
  status: "LIVE" | "WAITING" | "SCHEDULED" | "EXPIRED" | "OFF";
};

export type DashboardBannerList = {
  items: DashboardBanner[];
  destinations: { path: string; label: string; action: string }[];
  maxVisible: number;
};

export type PublicFAQ = {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

// Bản ghi FAQ trên dashboard: một nguồn cho trang Hỏi đáp và trợ lý ảo.
/** Phần của câu hỏi đáp phải qua duyệt. */
export type FAQContent = { question: string; answer: string; category: string | null; keywords: string[]; isMedical: boolean };

export type DashboardFAQ = PublicFAQ & FAQContent & {
  showOnWeb: boolean;
  useInChatbot: boolean;
  /** null: câu mới, chưa từng được dùng. */
  approvedAt: string | null;
  pending: (FAQContent & { submittedAt: string; submittedById: string; submittedByName: string; returned?: { reason: string; byName: string } }) | null;
};

export type FAQVersions = {
  /** Số lần câu trả lời dùng bản hiện tại bị chê. */
  disliked: number;
  items: { id: string; approvedByName: string | null; approvedAt: string; restored: boolean; current: boolean; first?: boolean; selfApproved?: boolean; content: FAQContent }[];
};

// ---- Bài viết kiến thức sức khỏe ----

export type ArticleStatus = "DRAFT" | "PUBLISHED";

export type ArticleSummary = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  category: string | null;
  /** Ảnh bìa bài viết; null khi bài chưa có ảnh. */
  coverImage: string | null;
  authorId?: string | null; // chỉ có ở dashboard, trang công khai không trả mã tài khoản
  writtenByMe?: boolean; // người đang xem đã viết hoặc sửa bài: không tự duyệt được
  authorName: string | null;
  reviewedById?: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  status: ArticleStatus;
  publishedAt: string | null;
  updatedAt: string;
  department: { id: string; name: string; slug: string | null } | null;
};

export type Article = ArticleSummary & {
  content: string;
  createdAt: string;
  departmentId: string | null;
};

export type PublicArticleList = {
  items: ArticleSummary[];
  categories: { name: string; count: number }[];
  pagination: Pagination;
};

/** Phần giới thiệu công khai do bác sĩ soạn; chỉ hiện sau khi quản trị duyệt. */
export type DoctorProfileContent = {
  bio: string | null;
  motto: string | null;
  careerTimeline: TimelineEntry[];
  memberships: string[];
  expertise: string[];
};

export type DoctorProfileContentState = DoctorProfileContent & {
  profileReviewerName: string | null;
  profileUpdatedAt: string | null;
  profileDraft: Partial<DoctorProfileContent> | null;
  profileDraftAt: string | null;
};
