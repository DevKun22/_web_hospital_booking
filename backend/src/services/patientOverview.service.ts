import { prisma } from "../config/prisma.js";
import { logger } from "../observability/logger.js";
import PatientAppointmentReadRepository from "../repositories/patientAppointmentRead.repository.js";
import { activeUntilOf } from "../utils/appointmentValidity.js";
import PatientPortalService from "./patientPortal.service.js";
import { visitSummaryOf } from "./patientVisit.service.js";

// Trang Tổng quan của người khám: lịch tới, việc cần làm, lần khám gần nhất. Số tiền và trạng thái lấy từ cùng nơi với trang
// Hóa đơn, Đơn thuốc và Kun. Mỗi phần đọc riêng: phần nào lỗi thì trả null cho phần đó, các phần khác vẫn hiện.

const UPCOMING_LIMIT = 3;
const FETCH_LIMIT = 100;
const RESULT_DAYS = 14;

export type OverviewTodo = {
  kind: "PAY" | "PAY_MORE" | "REFUND" | "PICKUP" | "CONTACT" | "RESULT";
  title: string;
  detail: string;
  amount: number | null;
  /** id null: nhiều mục, mở danh sách. */
  target: { kind: "invoice" | "prescription" | "record"; id: string | null };
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const todosOf = async (patientId: string): Promise<OverviewTodo[]> => {
  const [{ items: invoices }, { items: prescriptions }, results] = await Promise.all([
    PatientPortalService.listInvoices(patientId, { page: 1, limit: FETCH_LIMIT }),
    PatientPortalService.listPrescriptions(patientId, { page: 1, limit: FETCH_LIMIT }),
    prisma.notification.findMany({
      where: { userId: patientId, type: "MEDICAL_RESULT_PUBLISHED", entityType: "MEDICAL_RECORD", readAt: null, createdAt: { gte: new Date(Date.now() - RESULT_DAYS * 86_400_000) } },
      orderBy: { createdAt: "desc" },
      select: { entityId: true },
    }),
  ]);
  const records = await prisma.medicalRecord.findMany({
    where: { patientId, status: "PUBLISHED", id: { in: results.flatMap((item) => (item.entityId ? [item.entityId] : [])) } },
    orderBy: { publishedAt: "desc" },
    select: { id: true, recordCode: true, appointment: { select: { patientName: true } } },
  });

  const todos: OverviewTodo[] = [];
  const addMoney = (kind: "PAY" | "PAY_MORE" | "REFUND", rows: { id: string; code: string; patientName: string; amount: number }[], one: string, many: string, detail: string) => {
    if (!rows.length) return;
    const only = rows.length === 1 ? rows[0] : null;
    todos.push({
      kind,
      title: only ? one : `${many} (${rows.length} hóa đơn)`,
      detail: only ? [`Của ${only.patientName}`, only.code, detail].filter(Boolean).join(" · ") : detail || "Mở danh sách để xem từng hóa đơn",
      amount: sum(rows.map((row) => row.amount)),
      target: { kind: "invoice", id: only?.id ?? null },
    });
  };
  const rowsOf = (amountOf: (item: (typeof invoices)[number]) => number) =>
    invoices.map((item) => ({ id: item.id, code: item.invoiceCode, patientName: item.appointment.patientName, amount: amountOf(item) })).filter((row) => row.amount > 0);

  addMoney("PAY", rowsOf((item) => (item.status === "UNPAID" ? item.finalAmount : 0)), "Thanh toán hóa đơn", "Cần thanh toán", "");
  addMoney("PAY_MORE", rowsOf((item) => item.supplementDue), "Trả thêm tiền thuốc bổ sung", "Trả thêm tiền thuốc", "Trả tại quầy");
  for (const [kind, state, title] of [["PICKUP", "WAITING", "Nhận thuốc tại quầy"], ["CONTACT", "CONTACT", "Liên hệ quầy thuốc"]] as const) {
    const rows = prescriptions.filter((item) => item.state === state);
    if (!rows.length) continue;
    const only = rows.length === 1 ? rows[0] : null;
    todos.push({
      kind,
      title: only ? title : `${title} (${rows.length} đơn)`,
      detail: only ? [`Của ${only.appointment.patientName}`, `đọc mã đơn ${only.prescriptionCode}`].join(" · ") : "Mở danh sách để xem từng đơn",
      amount: null,
      target: { kind: "prescription", id: only?.id ?? null },
    });
  }
  addMoney("REFUND", rowsOf((item) => item.refundPending ?? 0), "Nhận lại tiền thuốc", "Nhận lại tiền thuốc", "Đến quầy thu ngân, đọc mã hóa đơn");
  if (records.length) {
    const only = records.length === 1 ? records[0] : null;
    todos.push({
      kind: "RESULT",
      title: only ? "Có kết quả khám mới" : `Có ${records.length} kết quả khám mới`,
      detail: only ? `Của ${only.appointment.patientName} · ${only.recordCode}` : "Mở danh sách để xem từng kết quả",
      amount: null,
      target: { kind: "record", id: only?.id ?? null },
    });
  }
  return todos;
};

const lastVisitOf = async (patientId: string) => {
  const last = await prisma.appointment.findFirst({
    where: { patientId, status: "COMPLETED" },
    orderBy: [{ appointmentDate: "desc" }, { startTime: "desc" }],
    select: { id: true },
  });
  if (!last) return { appointment: null, related: null };
  const [appointment, related] = await Promise.all([PatientAppointmentReadRepository.findById(patientId, last.id), visitSummaryOf(patientId, last.id)]);
  return { appointment, related };
};

export const patientOverviewOf = async (patientId: string) => {
  const parts = await Promise.allSettled([PatientAppointmentReadRepository.listUpcoming(patientId, UPCOMING_LIMIT), todosOf(patientId), lastVisitOf(patientId)]);
  const failures = parts.filter((part) => part.status === "rejected");
  for (const failure of failures) logger.error("[PATIENT_OVERVIEW] section failed:", failure.reason);
  if (failures.length === parts.length) throw failures[0].reason;
  const [upcoming, todos, lastVisit] = parts;
  return {
    upcoming: upcoming.status === "fulfilled" ? { total: upcoming.value.total, items: upcoming.value.items.map((item) => ({ ...item, activeUntil: activeUntilOf(item) })) } : null,
    todos: todos.status === "fulfilled" ? todos.value : null,
    lastVisit: lastVisit.status === "fulfilled" ? lastVisit.value : null,
  };
};
