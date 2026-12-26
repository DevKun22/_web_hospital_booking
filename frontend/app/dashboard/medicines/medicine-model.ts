import { formatVietnamDate } from "@/lib/date";

export type Medicine = {
  id: string;
  code: string;
  name: string;
  activeIngredient: string | null;
  strength: string | null;
  dosageForm: string | null;
  unit: string;
  stockQuantity: number;
  minStock: number;
  unitPrice: number;
  isActive: boolean;
  /** Tồn cấp được (không tính lô đã hết hạn). */
  sellableQuantity: number;
  expiredQuantity: number;
  nearestExpiry: string | null;
};

export type Batch = {
  id: string;
  batchNumber: string;
  expiryDate: string;
  receivedQuantity: number;
  quantity: number;
  status: "EXPIRED" | "EXPIRING" | "OK";
  daysLeft: number;
};

export type BatchList = {
  items: Batch[];
  summary: { stockQuantity: number; sellableQuantity: number; unbatchedQuantity: number };
};

export type Movement = {
  id: string;
  type: "RECEIPT" | "DISPENSE" | "ADJUSTMENT";
  quantity: number;
  balanceAfter: number;
  reason: string | null;
  createdAt: string;
  batch: { id: string; batchNumber: string; expiryDate: string } | null;
  actor: { fullName: string };
  prescriptionItem: { prescription: { prescriptionCode: string } } | null;
};

export const batchTone = { EXPIRED: "bad", EXPIRING: "warn", OK: "good" } as const;
export const batchLabel = { EXPIRED: "Hết hạn", EXPIRING: "Sắp hết hạn", OK: "Còn hạn" } as const;
/** Một dòng lịch sử kho viết thành câu, ví dụ "Nhập thêm 99 viên". */
export const movementText = (move: Pick<Movement, "type" | "quantity">, unit: string) =>
  `${move.type === "RECEIPT" ? "Nhập thêm" : move.type === "DISPENSE" ? "Cấp" : move.quantity > 0 ? "Điều chỉnh tăng" : "Điều chỉnh giảm"} ${Math.abs(move.quantity)} ${unit}`;

export const medicineLabel = (medicine: Pick<Medicine, "name" | "strength">) => `${medicine.name} ${medicine.strength || ""}`.trim();
export const isoToDate = (iso: string) => formatVietnamDate(`${iso}T00:00:00+07:00`);
