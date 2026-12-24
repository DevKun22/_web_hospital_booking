import { prisma } from "../config/prisma.js";
import { withoutRepeatedStrength } from "../utils/medicineName.js";
import { formatVnd as money, NO_BILLING, PRESCRIPTION_STATES, prescriptionNoteOf, prescriptionStateOf, type StateTone } from "../utils/prescriptionState.js";
import InvoiceMedicineService from "./invoiceMedicine.service.js";

// Tình trạng của một lần khám nhìn từ phía người khám: từng đơn thuốc đang ở đâu, còn việc gì phải làm, có những hồ sơ nào.
// Tính một lần ở đây; màn lịch khám, hóa đơn, kết quả khám, đơn thuốc trên web và app cùng Kun chỉ hiển thị lại.

/** Đơn đã từng đưa cho người khám: đang hiệu lực, hoặc đã phát hành rồi bị hủy (phải thấy để không dùng nhầm). */
export const PATIENT_VISIBLE_PRESCRIPTION = {
  OR: [{ status: "ISSUED" as const }, { status: "CANCELLED" as const, issuedAt: { not: null } }],
};

const RANK: Record<StateTone, number> = { TODO: 0, NEUTRAL: 1, DONE: 1, CANCELLED: 2 };

type Item = { medicineName: string; quantity: number | null; unit: string | null; fulfillmentStatus: string };
type PrescriptionRow = { id: string; status: string; dispenseStatus: string; issuedAt: Date | null; appointment: { id: string }; items: Item[] };

/** Thêm trạng thái, tiền và tên thuốc gọn vào các đơn; trong một lần khám, đơn cần làm gì đó đứng đầu, đơn đã hủy đứng cuối. */
export const describePrescriptions = async <T extends PrescriptionRow>(rows: T[]) => {
  const billings = await InvoiceMedicineService.prescriptionBillings(rows.map((row) => row.id));
  const invoices = rows.length
    ? await prisma.invoice.findMany({ where: { appointmentId: { in: [...new Set(rows.map((row) => row.appointment.id))] } }, select: { appointmentId: true, status: true } })
    : [];
  const invoiceStatus = new Map(invoices.map((invoice) => [invoice.appointmentId, invoice.status as string]));
  const described = await Promise.all(
    rows.map(async (row) => {
      const billing = billings.get(row.id) ?? NO_BILLING;
      const open = row.status === "ISSUED" && row.dispenseStatus !== "DISPENSED";
      const state = prescriptionStateOf(row, billing, open ? await InvoiceMedicineService.medicineCoverage(row.id) : null);
      return {
        ...row,
        items: row.items.map((item) => ({ ...item, medicineName: withoutRepeatedStrength(item.medicineName) })) as T["items"],
        billing,
        state,
        stateLabel: PRESCRIPTION_STATES[state].label,
        stateTone: PRESCRIPTION_STATES[state].tone,
        stateNote: prescriptionNoteOf(state, billing, invoiceStatus.get(row.appointment.id) ?? null),
      };
    }),
  );
  const visits = [...new Set(rows.map((row) => row.appointment.id))];
  return described.sort(
    (a, b) =>
      visits.indexOf(a.appointment.id) - visits.indexOf(b.appointment.id) ||
      RANK[a.stateTone] - RANK[b.stateTone] ||
      (b.issuedAt?.getTime() ?? 0) - (a.issuedAt?.getTime() ?? 0),
  );
};

export type VisitTodo = { kind: "PAY" | "PAY_MORE" | "PICKUP" | "CONTACT" | "REFUND"; title: string; detail: string; hint: string; target: { kind: "invoice" | "prescription"; id: string } };
export type VisitLink = { kind: "appointment" | "record" | "prescriptions" | "invoice"; id: string | null; label: string; note: string };

const medicinesOf = (items: Item[]) => items.map((item) => `${item.medicineName}${item.quantity ? ` · ${item.quantity} ${item.unit ?? ""}`.trimEnd() : ""}`).join(", ");

const INVOICE_NOTES: Record<string, string> = { UNPAID: "Chờ thanh toán", PAID: "Đã thanh toán", REFUNDED: "Đã hoàn tiền", CANCELLED: "Đã hủy" };

/** Việc còn lại và các hồ sơ của một lần khám. Danh tính lấy từ token nên mọi truy vấn đều lọc theo patientId. */
export const visitSummaryOf = async (patientId: string, appointmentId: string) => {
  const [appointment, invoice, record, rows] = await Promise.all([
    prisma.appointment.findFirstOrThrow({ where: { id: appointmentId, patientId }, select: { appointmentDate: true, startTime: true } }),
    prisma.invoice.findFirst({
      where: { appointmentId, patientId },
      select: { id: true, invoiceCode: true, status: true, finalAmount: true, supplements: { where: { status: "UNPAID" }, select: { amount: true } } },
    }),
    prisma.medicalRecord.findFirst({ where: { appointmentId, patientId, status: "PUBLISHED" }, select: { id: true } }),
    prisma.prescription.findMany({
      where: { appointmentId, patientId, ...PATIENT_VISIBLE_PRESCRIPTION },
      select: {
        id: true, prescriptionCode: true, status: true, dispenseStatus: true, issuedAt: true,
        appointment: { select: { id: true } },
        items: { orderBy: { sortOrder: "asc" }, select: { medicineName: true, quantity: true, unit: true, fulfillmentStatus: true } },
      },
    }),
  ]);
  const [prescriptions, refundLines] = await Promise.all([
    describePrescriptions(rows),
    invoice?.status === "PAID" ? InvoiceMedicineService.refundableMedicineLines(prisma, [invoice.id]) : [],
  ]);
  const refund = refundLines.reduce((sum, line) => sum + line.amount, 0);
  const extra = invoice?.status === "PAID" ? invoice.supplements.reduce((sum, item) => sum + item.amount, 0) : 0;

  const todos: VisitTodo[] = [];
  if (invoice?.status === "UNPAID") {
    todos.push({ kind: "PAY", title: `Thanh toán ${money(invoice.finalAmount)}`, detail: "Hóa đơn của lần khám này", hint: "Mở hóa đơn để thanh toán", target: { kind: "invoice", id: invoice.id } });
  }
  if (invoice && extra > 0) {
    todos.push({ kind: "PAY_MORE", title: `Trả thêm ${money(extra)} tại quầy`, detail: "Tiền thuốc bổ sung", hint: "Không lấy thuốc thì mở hóa đơn để bỏ khoản này", target: { kind: "invoice", id: invoice.id } });
  }
  for (const item of prescriptions) {
    if (item.state === "WAITING") {
      todos.push({ kind: "PICKUP", title: item.billing.collected > 0 ? "Nhận thuốc đã trả tiền" : "Nhận thuốc", detail: medicinesOf(item.items), hint: `Đến quầy thuốc, đọc mã đơn ${item.prescriptionCode}`, target: { kind: "prescription", id: item.id } });
    }
    if (item.state === "CONTACT") {
      todos.push({ kind: "CONTACT", title: "Liên hệ quầy thuốc", detail: medicinesOf(item.items), hint: item.stateNote ?? "Hỏi quầy thuốc về đơn này", target: { kind: "prescription", id: item.id } });
    }
  }
  if (invoice && refund > 0) {
    todos.push({ kind: "REFUND", title: `Nhận lại ${money(refund)}`, detail: "Tiền thuốc không được cấp", hint: `Đến quầy thu ngân, đọc mã hóa đơn ${invoice.invoiceCode}`, target: { kind: "invoice", id: invoice.id } });
  }

  const [year, month, day] = appointment.appointmentDate.toISOString().slice(0, 10).split("-");
  const links: VisitLink[] = [{ kind: "appointment", id: appointmentId, label: "Lịch khám", note: `${day}/${month}/${year} · ${appointment.startTime}` }];
  if (record) links.push({ kind: "record", id: record.id, label: "Kết quả khám", note: "Đã có" });
  if (prescriptions.length) {
    const counts = new Map<string, number>();
    for (const item of prescriptions) counts.set(PRESCRIPTION_STATES[item.state].short, (counts.get(PRESCRIPTION_STATES[item.state].short) ?? 0) + 1);
    const only = prescriptions.length === 1 ? prescriptions[0] : null;
    links.push({
      kind: "prescriptions",
      id: only?.id ?? null,
      label: only ? "Đơn thuốc" : `Đơn thuốc (${prescriptions.length})`,
      note: only ? only.stateLabel : [...counts].map(([name, count]) => `${count} ${name}`).join(" · "),
    });
  }
  if (invoice) {
    links.push({
      kind: "invoice",
      id: invoice.id,
      label: `Hóa đơn ${money(invoice.finalAmount)}`,
      note: [INVOICE_NOTES[invoice.status] ?? "", extra > 0 ? `trả thêm ${money(extra)} tại quầy` : "", refund > 0 ? `chờ hoàn ${money(refund)}` : ""].filter(Boolean).join(" · "),
    });
  }
  return { appointmentId, invoiceId: invoice?.id ?? null, invoiceStatus: invoice?.status ?? null, recordId: record?.id ?? null, todos, links };
};
