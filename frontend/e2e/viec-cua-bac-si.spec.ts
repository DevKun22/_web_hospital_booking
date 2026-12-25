import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Màn "Việc của tôi": mọi nút mở phải tới đúng màn khám của đúng ca, các nhóm lịch cộng đủ tổng, việc còn dở lấy theo máy chủ.

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const now = "2026-12-25T01:00:00.000Z";
const doctor = { id: "d1", userId: "u1", title: "BS.", specialization: null, user: { fullName: "Trần Hồng Vy", avatar: null }, department: { id: "dep", name: "Nội", slug: null } };
const visit = (id: string, status: string, startTime: string, patientName: string, timeGroup: string) => ({
  id, bookingCode: `BK-${id}`, appointmentDate: "2026-12-25", startTime, endTime: "17:00", status, timeGroup, patientName, patientPhone: "0900000000",
  reason: "Đau họng", allergies: null, allergyAlert: null, medicalHistory: null, doctor, department: doctor.department, package: null, invoice: null,
});
const visits = [
  visit("done", "COMPLETED", "08:00", "Người Đã Khám", "DONE"),
  visit("miss", "NO_SHOW", "08:30", "Người Vắng", "NO_SHOW"),
  visit("move", "RESCHEDULED", "09:00", "Người Đổi Lịch", "MOVED"),
  visit("next", "CHECKED_IN", "10:00", "Người Đã Đến", "UPCOMING"),
];
const rx = (id: string) => ({ id, prescriptionCode: `DT-${id}`, status: "DRAFT", note: null, issuedAt: null, cancelledAt: null, items: [] });
const record = (id: string, name: string, gaps: string[], prescriptions: unknown[]) => ({
  id: `r-${id}`, recordCode: `MR-${id}`, gaps, symptoms: null, diagnosis: gaps.includes("CONCLUSION") ? null : "Viêm họng", treatment: null, doctorNotes: null,
  status: "DRAFT", resultPdfUrl: null, publishedAt: null, createdAt: now, updatedAt: now,
  patient: { id: `p-${id}`, fullName: name, phone: "0900000000", email: null }, doctor, labResults: [], prescriptions, prescriptionAccess: true,
  appointment: { ...visit(id, id === "next" ? "IN_PROGRESS" : "COMPLETED", "08:00", name, "DONE") },
});
const records = [
  record("old", "Người Thiếu Kết Luận", ["CONCLUSION"], []),
  record("rx", "Người Có Đơn Nháp", ["DRAFT_PRESCRIPTION"], [rx("rx1")]),
  record("done", "Người Đã Khám", [], []),
  record("next", "Người Đã Đến", ["CONCLUSION"], []),
];

async function mockDoctor(page: Page) {
  const listQueries: string[] = [];
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    const page1 = (items: unknown[]) => reply({ items, pagination: { page: 1, limit: 20, total: items.length, totalPages: 1 }, meta: { page: 1, totalPages: 1, total: 0, unreadCount: 0 } });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") {
      return reply({ id: "u1", fullName: "Trần Hồng Vy", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["appointment.view", "appointment.exam_start", "appointment.exam_finish", "record.view", "record.edit", "prescription.write", "prescription.view"] });
    }
    if (path === "/dashboard/statistics/doctor-workspace") {
      return reply({ todayAppointments: visits, unfinishedRecords: records.slice(0, 2), todaySlots: [{ id: "s1", status: "AVAILABLE", isPast: true }, { id: "s2", status: "AVAILABLE", isPast: false }], counts: { checkedIn: 1, inProgress: 0, overdue: 0, draftRecords: 27, unfinished: 6 } });
    }
    if (path === "/dashboard/medical-records") {
      listQueries.push(url.search);
      const q = url.searchParams.get("q");
      return page1(q ? records.filter((item) => item.appointment.bookingCode.toUpperCase() === q.toUpperCase()) : records);
    }
    const one = records.find((item) => path === `/dashboard/medical-records/${item.id}`);
    if (one) return reply(one);
    if (path === "/dashboard/prescriptions/rx1") {
      return reply({ ...rx("rx1"), createdAt: now, updatedAt: now, dispenseStatus: "NOT_DISPENSED", patient: records[1].patient, doctor, appointment: records[1].appointment, medicalRecord: { id: "r-rx", recordCode: "MR-rx", status: "DRAFT", diagnosis: null, treatment: null } });
    }
    if (path === "/dashboard/prescriptions/rx1/billing") return reply({ collected: 0, unpaid: 0, refundPending: 0, refunded: 0, documents: [] });
    if (path === "/dashboard/appointments/next/start") return reply({ ...visits[3], status: "IN_PROGRESS" });
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    if (path === "/dashboard/prescriptions/medicine-options") return reply([]);
    return page1([]);
  });
  return listQueries;
}

test("mỗi nút mở tới đúng màn khám của đúng ca", async ({ page }) => {
  const queries = await mockDoctor(page);
  const back = async () => {
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Việc của tôi", level: 1 })).toBeVisible();
  };
  const exam = (name: string) => page.getByRole("dialog", { name: new RegExp(name) });

  await back();
  await page.getByRole("link", { name: "Mở đơn" }).click();
  await expect(exam("Người Có Đơn Nháp")).toBeVisible();
  await expect(exam("Người Có Đơn Nháp").getByText("Đơn chưa có thuốc")).toBeVisible();
  // Mở từ liên kết thì tìm thẳng ca đó, không tải danh sách hôm nay trước.
  expect(queries.every((query) => query.includes("q=BK-RX") && !query.includes("date="))).toBe(true);

  await back();
  await page.getByRole("link", { name: "Ghi tiếp" }).click();
  await expect(exam("Người Thiếu Kết Luận")).toBeVisible();

  await back();
  await page.getByRole("row", { name: /Người Đã Khám/ }).click();
  await expect(exam("Người Đã Khám")).toBeVisible();

  await back();
  await page.getByRole("region", { name: "Ca tiếp theo" }).getByRole("button", { name: "Bắt đầu khám" }).click();
  await expect(exam("Người Đã Đến")).toBeVisible();
});

test("số liệu khớp nhau và phần còn dở dẫn tới đúng danh sách", async ({ page }) => {
  const queries = await mockDoctor(page);
  await page.goto("/dashboard");
  await expect(page.getByText("4 lịch hôm nay · còn 1 giờ trống")).toBeVisible();
  for (const name of [/Tất cả\s*4/, /Chờ khám\s*1/, /Đang khám\s*0/, /Hoàn tất\s*1/, /Không diễn ra\s*2/]) {
    await expect(page.getByRole("tab", { name })).toBeVisible();
  }
  // Bấm phím Enter trên nút trong dòng là bấm nút, không mở dòng.
  await page.getByRole("row", { name: /Người Đã Khám/ }).getByRole("link", { name: "Mở hồ sơ" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/recordCode=BK-done/);

  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Xem cả 6 hồ sơ còn dở" }).click();
  await expect(page.getByRole("tab", { name: "Còn dở" })).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => queries.at(-1)).toContain("view=UNFINISHED");
  expect(queries.at(-1)).not.toContain("date=");
});
