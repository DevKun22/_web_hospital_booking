import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { DsTone } from "@/components/ds";
import { apiRequest } from "@/lib/api";
import { formatVietnamDateTime } from "@/lib/date";
import { liveQuery } from "@/lib/live-query";

// Hàng đợi quầy thuốc: máy chủ đã chia nhóm, xếp thứ tự và tính lô sẽ lấy; trang chủ dược sĩ và trang Cấp thuốc dùng chung.

export const queueGroups = ["READY", "WAITING_PAYMENT", "STALE", "DISPENSED"] as const;
export type QueueGroup = (typeof queueGroups)[number];

export const queueGroupLabel: Record<QueueGroup, string> = {
  READY: "Cấp được ngay",
  WAITING_PAYMENT: "Chờ thu tiền",
  STALE: "Quá 7 ngày chưa lấy",
  DISPENSED: "Đã cấp",
};

export type QueueItem = {
  id: string;
  medicineName: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  quantity: number | null;
  unit: string | null;
  instruction: string | null;
  medicineId: string | null;
  dispensedQuantity: number;
  fulfillmentStatus: "PENDING" | "DISPENSED" | "OUTSIDE" | "OUT_OF_STOCK";
  fulfillmentNote: string | null;
  medicine: { id: string; code: string; name: string; unit: string } | null;
  /** Chỉ có ở dòng sắp cấp: lấy lô nào, còn đủ không. */
  stock: {
    issue: "SHORT" | "INACTIVE" | "NO_QUANTITY" | null;
    available: number;
    lots: { batchNumber: string; expiryDate: string; quantity: number }[];
    unbatched: number;
  } | null;
};

export type QueuePrescription = {
  id: string;
  prescriptionCode: string;
  note: string | null;
  issuedAt: string | null;
  readyAt: string;
  /** CLOSED: hóa đơn đã hủy hoặc hoàn, không còn trong hàng đợi. */
  group: QueueGroup | "CLOSED";
  dispensedAt: string | null;
  dispenseNote: string | null;
  patient: { fullName: string; phone: string | null };
  doctor: { title: string | null; user: { fullName: string } };
  appointment: {
    bookingCode: string;
    patientName: string;
    appointmentDate: string;
    startTime: string;
    /** Chỉ có giá trị khi khai dị ứng thật. */
    allergies: string | null;
    invoice: { invoiceCode: string; status: "UNPAID" | "PAID" | "CANCELLED" | "REFUNDED" } | null;
  };
  dispensedBy: { fullName: string } | null;
  items: QueueItem[];
  stockIssueCount: number;
};

export type QueuePage = {
  items: QueuePrescription[];
  counts: Record<QueueGroup, number>;
  pagination: { page: number; total: number; totalPages: number };
};

const queuePath = "/dashboard/pharmacy/prescriptions";

export function usePharmacyQueue({ group, q, page = 1, limit = 20 }: { group: QueueGroup; q?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: ["dashboard", "pharmacy", "queue", group, q ?? "", page, limit],
    queryFn: () => apiRequest<QueuePage>(queuePath, { query: { group, q: q || undefined, page, limit } }),
    ...liveQuery,
    placeholderData: keepPreviousData,
  });
}

export const pharmacyPrescriptionKey = (id: string) => ["dashboard", "pharmacy", "prescription", id] as const;

/** Đơn đang mở: đọc theo mã, vì đơn đổi nhóm là rời danh sách đang xem. */
export function usePharmacyPrescription(id: string) {
  return useQuery({
    queryKey: pharmacyPrescriptionKey(id),
    queryFn: () => apiRequest<QueuePrescription>(`${queuePath}/${id}`),
    ...liveQuery,
  });
}

/** Vì sao đơn chưa cấp được, nói theo việc còn thiếu. */
export const paymentState = ({ group, appointment: { invoice } }: Pick<QueuePrescription, "group" | "appointment">): { label: string; tone: DsTone; ok: boolean } => {
  if (group === "CLOSED") return { label: invoice?.status === "REFUNDED" ? "Hóa đơn đã hoàn tiền" : "Hóa đơn đã hủy", tone: "bad", ok: false };
  if (group === "WAITING_PAYMENT") {
    return { label: !invoice ? "Chưa có hóa đơn" : invoice.status === "PAID" ? "Chưa thu tiền thuốc bổ sung" : "Chưa thanh toán", tone: "warn", ok: false };
  }
  return { label: invoice?.status === "PAID" ? "Đã thanh toán" : "Không cần thu tiền", tone: "good", ok: true };
};

export const queueTimeText = (item: Pick<QueuePrescription, "group" | "readyAt" | "issuedAt" | "dispensedAt">) => {
  if (item.group === "DISPENSED") return `cấp lúc ${formatVietnamDateTime(item.dispensedAt)}`;
  if (item.group === "WAITING_PAYMENT") return `kê lúc ${formatVietnamDateTime(item.issuedAt)}`;
  return `cấp được từ ${formatVietnamDateTime(item.readyAt)}`;
};
