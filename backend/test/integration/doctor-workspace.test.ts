import { assert, authCookie, createStoredAppointment, dashboardCall, fixture, prisma, test } from "./support/context.js";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { getVietnamToday, toDateOnly } from "../../src/utils/time.js";

// Màn làm việc của bác sĩ trên web và app đọc chung các con số, nhóm lịch và quy tắc khung giờ ở đây.

const dayFromToday = (days: number) => new Date(getVietnamToday().getTime() + days * 86_400_000);

// Lịch thử không giữ khung giờ, để đặt được nhiều lịch ở nhiều ngày.
const storeOn = async (days: number, status: AppointmentStatus, phone: string, bookingCode: string) => {
  const appointment = await createStoredAppointment({ status: "CONFIRMED", phone, bookingCode });
  return prisma.appointment.update({ where: { id: appointment.id }, data: { status, appointmentDate: dayFromToday(days), timeSlotId: null } });
};

test("bác sĩ thấy đúng nhóm lịch sắp tới, quá giờ và số đếm thật", async () => {
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  await storeOn(-2, "CONFIRMED", "0911200001", "DW-LATE");
  await storeOn(-1, "IN_PROGRESS", "0911200002", "DW-UNCLOSED");
  await storeOn(-1, "COMPLETED", "0911200003", "DW-DONE");
  await storeOn(3, "CONFIRMED", "0911200004", "DW-NEXT");

  const list = async (view: string) => {
    const response = await dashboardCall("GET", `/api/v1/dashboard/appointments?view=${view}`, cookie);
    assert.equal(response.status, 200);
    return (response.body.data.items as { bookingCode: string; timeGroup: string }[]).map((item) => [item.bookingCode, item.timeGroup]);
  };
  assert.deepEqual(await list("OVERDUE"), [["DW-UNCLOSED", "UNCLOSED"], ["DW-LATE", "OVERDUE"]]);
  assert.deepEqual(await list("UPCOMING"), [["DW-NEXT", "UPCOMING"]]);

  const workspace = await dashboardCall("GET", `/api/v1/dashboard/statistics/doctor-workspace?date=${toDateOnly(getVietnamToday())}`, cookie);
  assert.equal(workspace.status, 200);
  assert.deepEqual(workspace.body.data.counts, { overdue: 2, draftRecords: 0, unfinished: 0, freeSlots: 0 });
});

test("màn làm việc: lịch trong ngày đủ của riêng bác sĩ, lịch hủy ở cuối, giờ trống không tính giờ đã qua", async () => {
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const at = async (code: string, phone: string, status: AppointmentStatus, startTime: string) => {
    const item = await storeOn(1, status, phone, code);
    return prisma.appointment.update({ where: { id: item.id }, data: { startTime } });
  };
  await at("DW-D1", "0911200021", "CANCELLED_BY_PATIENT", "08:00");
  await at("DW-D2", "0911200022", "CONFIRMED", "10:00");
  await at("DW-D3", "0911200023", "CHECKED_IN", "09:00");
  const other = await at("DW-D4", "0911200024", "CONFIRMED", "09:30");
  await prisma.appointment.update({ where: { id: other.id }, data: { doctorId: fixture.doctorTwo.id } });
  await prisma.doctorTimeSlot.deleteMany({ where: { doctorId: fixture.doctorOne.id } });
  const slot = (days: number, startTime: string, status: "AVAILABLE" | "LOCKED" = "AVAILABLE") => ({ doctorId: fixture.doctorOne.id, date: dayFromToday(days), startTime, endTime: "23:59", status });
  await prisma.doctorTimeSlot.createMany({ data: [slot(1, "08:00"), slot(1, "09:00"), slot(1, "10:00", "LOCKED"), slot(-1, "08:00")] });

  const workspace = async (days: number) =>
    (await dashboardCall("GET", `/api/v1/dashboard/statistics/doctor-workspace?date=${toDateOnly(dayFromToday(days))}`, cookie)).body.data;
  const tomorrow = await workspace(1);
  assert.deepEqual((tomorrow.todayAppointments as { bookingCode: string }[]).map((item) => item.bookingCode), ["DW-D3", "DW-D2", "DW-D1"]);
  assert.equal(tomorrow.counts.freeSlots, 2);
  assert.equal((await workspace(-1)).counts.freeSlots, 0);
});

test("ca còn dở: chỉ tính ca đã khám xong còn thiếu kết luận hoặc còn đơn nháp", async () => {
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const visit = async (code: string, phone: string, status: AppointmentStatus, record: { diagnosis?: string; status?: "PUBLISHED" | "ARCHIVED" }, draftRx = false) => {
    const appointment = await storeOn(-1, status, phone, code);
    const keys = { appointmentId: appointment.id, doctorId: appointment.doctorId, patientId: appointment.patientId };
    const created = await prisma.medicalRecord.create({ data: { recordCode: `R-${code}`, ...keys, ...record } });
    if (draftRx) await prisma.prescription.create({ data: { prescriptionCode: `P-${code}`, medicalRecordId: created.id, ...keys } });
  };
  await visit("DW-U1", "0911200011", "COMPLETED", {});
  await visit("DW-U2", "0911200012", "COMPLETED", { diagnosis: "" });
  await visit("DW-U3", "0911200013", "COMPLETED", { diagnosis: "Viêm họng", status: "PUBLISHED" }, true);
  // Đủ nội dung, đang khám và đã lưu trữ đều không phải việc còn dở.
  await visit("DW-U4", "0911200014", "COMPLETED", { diagnosis: "Viêm họng" });
  await visit("DW-U5", "0911200015", "IN_PROGRESS", {});
  await visit("DW-U6", "0911200016", "COMPLETED", { status: "ARCHIVED" });

  const workspace = await dashboardCall("GET", `/api/v1/dashboard/statistics/doctor-workspace?date=${toDateOnly(getVietnamToday())}`, cookie);
  const { counts, unfinishedRecords } = workspace.body.data;
  assert.deepEqual([counts.unfinished, counts.draftRecords], [3, 4]);
  const codes = (items: { appointment: { bookingCode: string } }[]) => items.map((item) => item.appointment.bookingCode).sort();
  assert.deepEqual(codes(unfinishedRecords), ["DW-U1", "DW-U2", "DW-U3"]);
  assert.ok(unfinishedRecords.every((item: { gaps: string[] }) => item.gaps.length > 0));

  const list = await dashboardCall("GET", "/api/v1/dashboard/medical-records?view=UNFINISHED", cookie);
  assert.deepEqual(codes(list.body.data.items), ["DW-U1", "DW-U2", "DW-U3"]);
});

test("khung giờ đã qua không khóa được, khung có lịch hiện tên người khám", async () => {
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  await createStoredAppointment({ status: "CONFIRMED", phone: "0911200005", bookingCode: "DW-SLOT", timeSlotId: fixture.slotOne.id });
  const past = await prisma.doctorTimeSlot.create({
    data: { doctorId: fixture.doctorOne.id, date: dayFromToday(-1), startTime: "08:00", endTime: "08:30", status: "AVAILABLE" },
  });

  const locked = await dashboardCall("PATCH", `/api/v1/dashboard/doctor-time-slots/${past.id}/lock`, cookie, { lockReason: "Họp khoa" });
  assert.equal(locked.status, 409);
  const slotsOf = async (date: Date) => {
    const response = await dashboardCall("GET", `/api/v1/dashboard/doctor-time-slots?date=${toDateOnly(date)}&limit=200`, cookie);
    return response.body.data.items as { id: string; isPast: boolean; appointments: { patientName: string }[] }[];
  };
  assert.equal((await slotsOf(past.date)).find((slot) => slot.id === past.id)?.isPast, true);
  const booked = (await slotsOf(fixture.slotOne.date)).find((slot) => slot.id === fixture.slotOne.id);
  assert.equal(booked?.isPast, false);
  assert.ok(booked?.appointments[0]?.patientName);
});

test("bác sĩ báo nghỉ không phải gửi mã bác sĩ, quản trị thì phải chọn", async () => {
  const range = { from: toDateOnly(dayFromToday(1)), to: toDateOnly(dayFromToday(3)), reason: "Nghỉ phép" };
  const path = "/api/v1/dashboard/doctor-time-slots/close-range";
  const own = await dashboardCall("POST", path, await authCookie(fixture.doctorOneUser.id, "DOCTOR"), range);
  assert.equal(own.status, 200, JSON.stringify(own.body));
  assert.equal(await prisma.doctorTimeSlot.count({ where: { doctorId: { not: fixture.doctorOne.id }, status: "LOCKED" } }), 0);
  const admin = await dashboardCall("POST", path, await authCookie(fixture.adminUser.id, "ADMIN"), range);
  assert.equal(admin.status, 400);
});

// Ca đang khám có hồ sơ và một đơn nháp lấy thuốc kho.
const examWithDraft = async (code: string, phone: string, stock: number, quantity: number) => {
  const appointment = await storeOn(0, "IN_PROGRESS", phone, code);
  const medicine = await prisma.medicine.create({ data: { code: `M-${code}`, name: `Thuốc ${code}`, unit: "viên", unitPrice: 1000, stockQuantity: stock } });
  const record = await prisma.medicalRecord.create({
    data: { recordCode: `R-${code}`, appointmentId: appointment.id, doctorId: appointment.doctorId, patientId: appointment.patientId, diagnosis: "Viêm họng" },
  });
  const cookie = await authCookie(fixture.doctorOneUser.id, "DOCTOR");
  const created = await dashboardCall("POST", `/api/v1/dashboard/medical-records/${record.id}/prescription`, cookie, {
    items: [{ medicineId: medicine.id, medicineName: medicine.name, quantity, unit: "viên" }],
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const path = `/api/v1/dashboard/appointments/${appointment.id}`;
  return {
    call: (action: string, body: Record<string, unknown> = {}) => dashboardCall("PATCH", `${path}/${action}`, cookie, body),
    state: async () => {
      const [visit, prescription] = await Promise.all([
        prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } }),
        prisma.prescription.findUniqueOrThrow({ where: { id: created.body.data.id }, include: { items: true } }),
      ]);
      return [visit.status, prescription.status, prescription.items[0].fulfillmentStatus];
    },
  };
};

test("hoàn tất khám thì đơn nháp có thuốc được phát hành luôn", async () => {
  const exam = await examWithDraft("DW-RX", "0911200006", 100, 10);
  const done = await exam.call("complete");
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.deepEqual(await exam.state(), ["COMPLETED", "ISSUED", "PENDING"]);
});

test("hoàn tất khám khi kho thiếu thuốc phải xác nhận, chưa xác nhận thì không đổi gì", async () => {
  const exam = await examWithDraft("DW-SHORT", "0911200007", 2, 10);
  const refused = await exam.call("complete");
  assert.deepEqual([refused.status, refused.body.code], [409, "STOCK_SHORT_ACK_REQUIRED"]);
  assert.deepEqual(await exam.state(), ["IN_PROGRESS", "DRAFT", "PENDING"]);
  const done = await exam.call("complete", { acknowledgeShortage: true });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.deepEqual(await exam.state(), ["COMPLETED", "ISSUED", "OUT_OF_STOCK"]);
});

test("đang khám thì bác sĩ không hủy được lịch, quản trị vẫn hủy được", async () => {
  const appointment = await storeOn(0, "IN_PROGRESS", "0911200008", "DW-CANCEL");
  const path = `/api/v1/dashboard/appointments/${appointment.id}/cancel`;
  const body = { reason: "Người khám xin dừng" };
  assert.equal((await dashboardCall("PATCH", path, await authCookie(fixture.doctorOneUser.id, "DOCTOR"), body)).status, 409);
  assert.equal((await dashboardCall("PATCH", path, await authCookie(fixture.adminUser.id, "ADMIN"), body)).status, 200);
});
