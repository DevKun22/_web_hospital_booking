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
  assert.deepEqual(workspace.body.data.counts, { checkedIn: 0, inProgress: 1, overdue: 2, draftRecords: 0, draftPrescriptions: 0 });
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
    return response.body.data.items as { id: string; isPast: boolean; appointment: { patientName: string } | null }[];
  };
  assert.equal((await slotsOf(past.date)).find((slot) => slot.id === past.id)?.isPast, true);
  const booked = (await slotsOf(fixture.slotOne.date)).find((slot) => slot.id === fixture.slotOne.id);
  assert.equal(booked?.isPast, false);
  assert.ok(booked?.appointment?.patientName);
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
