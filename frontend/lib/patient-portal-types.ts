import type { InsuranceStatus } from "./health-insurance";
export type PatientUser = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string;
  avatar: string | null;
  isEmailVerified: boolean;
  patientProfile?: {
    dateOfBirth?: string | null;
    gender?: "MALE" | "FEMALE" | "OTHER" | null;
    cccd?: string | null;
    address?: string | null;
    hasBHYT?: boolean;
    healthInsuranceCode?: string | null;
    registeredHospital?: string | null;
    allergies?: string | null;
    medicalHistory?: string | null;
    familyHistory?: string | null;
    healthConsentVersion?: string | null;
  } | null;
};

/** Việc còn lại và hồ sơ của một lần khám, máy chủ soạn sẵn chữ để web và app nói giống nhau. */
export type VisitTodo = { kind: string; title: string; detail: string; hint: string; target: { kind: "invoice" | "prescription"; id: string } };
export type VisitLink = { kind: "appointment" | "record" | "prescriptions" | "invoice"; id: string | null; label: string; note: string };

export type RelatedRecords = {
  appointmentId: string;
  invoiceId: string | null;
  invoiceStatus: string | null;
  recordId: string | null;
  todos: VisitTodo[];
  links: VisitLink[];
};

/** Màn chi tiết nói gì ở từng trạng thái; máy chủ tính một lần cho web và app. */
export type AppointmentGuide = {
  phase: "WAITING" | "AT_CLINIC" | "DONE" | "OVERDUE" | "CLOSED";
  message: string;
  action: { kind: "VISIT_CODE" | "INVOICE" | "PRESCRIPTION" | "RECORD" | "APPOINTMENT" | "REBOOK"; label: string; targetId: string | null } | null;
  progress: { steps: string[]; current: number } | null;
  preparation: { id: string; title: string; description: string }[];
};

/** Lời hẹn tái khám của bác sĩ; máy chủ quyết định còn đặt được không. */
export type FollowUpOffer = {
  recordId: string;
  date: string;
  note: string | null;
  doctor: { id: string; fullName: string; departmentId: string };
  patientName: string;
  dependentProfileId: string | null;
  appointment: { id: string; bookingCode: string; date: string; startTime: string } | null;
  canBook: boolean;
};

export type PatientAppointment = {
  /** Chỉ có ở màn chi tiết, khi đã khám xong và bác sĩ có hẹn. */
  followUp?: FollowUpOffer | null;
  /** Số thứ tự trong khung giờ nhận nhiều người; giờ của lịch là giờ dự kiến của số này. */
  queueNumber?: number | null;
  /** Chỉ có ở màn chi tiết. */
  guide?: AppointmentGuide;
  /** Chỉ có ở màn chi tiết. */
  related?: RelatedRecords;
  id: string;
  bookingCode: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: string;
  patientName: string;
  recipientType?: "SELF" | "DEPENDENT";
  dependentProfileId?: string | null;
  reason?: string | null;
  estimatedPrice?: number;
  serviceFee?: number;
  hasBHYT?: boolean;
  insuranceStatus?: InsuranceStatus;
  insuranceRejectReason?: string | null;
  bhytDiscount?: number;
  finalAmount: number;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  cancelledReason?: string | null;
  completedAt?: string | null;
  /** Mốc cuối lịch còn được coi là "sắp tới", do máy chủ tính; null khi lịch đã đóng. */
  activeUntil?: string | null;
  // Mốc cuối để tự hủy do máy chủ tính theo chính sách.
  cancelDeadline?: string | null;
  // Người khám tự đổi giờ: còn mấy lượt và đến lúc nào; null khi lịch không đổi được hoặc đã tắt.
  reschedule?: { remaining: number; limit: number; deadline: string } | null;
  doctor: {
    id: string;
    title: string | null;
    specialization: string | null;
    user: { fullName: string; avatar: string | null };
  };
  department: { id: string; name: string; slug: string | null };
  // Nơi khám (thiếu hoặc null: cơ sở mặc định).
  facility?: { name: string; address: string } | null;
  package: { id: string; name: string; slug: string | null } | null;
};

export type PatientMedicalRecord = {
  /** Chỉ có ở màn chi tiết. */
  followUp?: FollowUpOffer | null;
  /** Chỉ có ở màn chi tiết. */
  related?: RelatedRecords;
  /** Chỉ có ở màn chi tiết. */
  prescriptions?: PatientPrescription[];
  id: string;
  recordCode: string;
  diagnosis: string | null;
  symptoms?: string | null;
  treatment?: string | null;
  prescription?: string | null;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  appointment: { bookingCode: string; patientName: string; dependentProfileId?: string | null };
  doctor: { title: string | null; specialization?: string | null; user: { fullName: string }; department?: { name: string; slug?: string | null } };
  resultFile?: { available: boolean; downloadUrl: string | null };
  labResults: Array<{ id: string; testName: string; resultValue?: string | null; unit?: string | null; referenceRange?: string | null; conclusion: string | null; file?: { available: boolean; downloadUrl: string | null } }>;
};

export type PatientPrescription = {
  /** Chỉ có ở màn chi tiết. */
  related?: RelatedRecords;
  id: string;
  prescriptionCode: string;
  state: "UNPAID" | "PREPARING" | "WAITING" | "CONTACT" | "DISPENSED" | "SELF_BUY" | "OUT_OF_STOCK" | "CANCELLED";
  stateLabel: string;
  stateTone: "TODO" | "DONE" | "NEUTRAL" | "CANCELLED";
  /** Tiền của đơn trong một dòng. */
  stateNote: string | null;
  billing: { collected: number; refundPending: number; refunded: number };
  cancelledAt?: string | null;
  issuedAt: string | null;
  note?: string | null;
  createdAt: string;
  appointment: { id: string; bookingCode: string; patientName?: string; dependentProfileId?: string | null; appointmentDate: string; startTime: string };
  doctor: { title: string | null; user: { fullName: string }; department?: { name: string } | null };
  items: Array<{ id: string; medicineName: string; dosage: string; frequency: string; duration?: string | null; quantity?: number | null; unit?: string | null; instruction?: string | null; fulfillmentStatus?: "PENDING" | "DISPENSED" | "OUTSIDE" | "OUT_OF_STOCK"; fulfillmentNote?: string | null }>;
};

export type PatientInvoice = {
  /** Chỉ có ở màn chi tiết. */
  related?: RelatedRecords;
  id: string;
  invoiceCode: string;
  finalAmount: number;
  totalAmount?: number;
  bhytDiscount?: number;
  status: string;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paidAt?: string | null;
  /** Giao dịch online còn dở, chỉ có ở màn chi tiết. */
  onlinePayment?: { id: string; provider: string; transactionCode: string; underReview: boolean; expiredAt: string } | null;
  /** Khoản trả thừa (trả trùng, không khớp hóa đơn) được hoàn riêng; lời báo do máy chủ soạn, app dùng chung. */
  surplusPayments?: Array<{ id: string; transactionCode: string; amount: number; state: "WAITING" | "PROCESSING" | "REFUNDED"; title: string; note: string; refundedAt: string | null }>;
  createdAt: string;
  appointment: { id?: string; bookingCode: string; patientName?: string; dependentProfileId?: string | null; appointmentDate?: string; startTime?: string; endTime?: string; department: { name: string }; doctor?: { title: string | null; user: { fullName: string } }; package?: { name: string } | null };
  items?: Array<{ id: string; description: string; quantity: number; unitPrice: number; amount: number }>;
  /** Tiền thuốc bổ sung còn phải trả tại quầy. */
  supplementDue?: number;
  // Tiền thuốc không được cấp: đang chờ cơ sở khám hoàn, đã hoàn.
  refundPending?: number;
  /** Yêu cầu hoàn toàn bộ đã gửi VNPay, chưa có kết quả. */
  refundInProgress?: { amount: number; requestedAt: string | null; note: string } | null;
  refunded?: number;
  refundLines?: Array<{ id: string; description: string; amount: number; reason: "CANCELLED" | "OUTSIDE" | "OUT_OF_STOCK" | null; refundedAt: string | null }>;
  supplements?: Array<{ id: string; supplementCode: string; amount: number; status: string; paidAt: string | null; items: Array<{ id: string; description: string; quantity: number; unitPrice: number; amount: number }> }>;
};

export type PatientDependent = {
  id: string;
  fullName: string;
  relationship: string;
  dateOfBirth: string | null;
  hasBHYT: boolean;
  phone?: string | null;
  email?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER" | null;
  cccd?: string | null;
  address?: string | null;
  healthInsuranceCode?: string | null;
  registeredHospital?: string | null;
  allergies?: string | null;
  medicalHistory?: string | null;
  familyHistory?: string | null;
  consentVersion?: string;
};

export type PatientSession = {
  id: string;
  deviceName: string | null;
  platform: string | null;
  userAgent: string | null;
  ipAddress?: string | null;
  appVersion?: string | null;
  createdAt?: string;
  expiresAt?: string;
  lastUsedAt: string;
  isCurrent: boolean;
};

export type PatientNotificationType =
  | "SYSTEM_ANNOUNCEMENT"
  | "APPOINTMENT_CONFIRMED"
  | "APPOINTMENT_RESCHEDULED"
  | "APPOINTMENT_CANCELLED"
  | "APPOINTMENT_REMINDER"
  | "APPOINTMENT_NO_SHOW"
  | "APPOINTMENT_CHECKED_IN"
  | "APPOINTMENT_IN_PROGRESS"
  | "APPOINTMENT_COMPLETED"
  | "MEDICAL_RESULT_PUBLISHED"
  | "PRESCRIPTION_ISSUED"
  | "PRESCRIPTION_DISPENSED"
  | "INVOICE_CREATED"
  | "PAYMENT_SUCCEEDED"
  | "PAYMENT_REFUNDED"
  | string;

export type PatientNotification = {
  id: string;
  type: PatientNotificationType;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  publishedAt: string;
  createdAt: string;
  readAt: string | null;
  isRead: boolean;
};

export type OverviewTodo = {
  kind: "PAY" | "PAY_MORE" | "REFUND" | "PICKUP" | "CONTACT" | "RESULT";
  title: string;
  detail: string;
  amount: number | null;
  /** id null: nhiều mục, mở danh sách. */
  target: { kind: "invoice" | "prescription" | "record"; id: string | null };
};

// Trang tổng quan do máy chủ gom sẵn; phần nào null là phần đó chưa đọc được, các phần khác vẫn dùng được.
export type PatientPortalOverview = {
  upcoming: { total: number; items: PatientAppointment[] } | null;
  todos: OverviewTodo[] | null;
  lastVisit: { appointment: PatientAppointment | null; related: RelatedRecords | null } | null;
};

