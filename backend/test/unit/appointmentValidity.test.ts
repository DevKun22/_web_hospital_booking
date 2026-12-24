import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppointmentStatus } from "../../generated/prisma/enums.js";
import { recordGapsOf } from "../../src/services/dataVisibility.js";
import { activeUntilOf, appointmentGroupOf, OPEN_APPOINTMENT_STATUSES, pastDueWhere } from "../../src/utils/appointmentValidity.js";

const visit = (status: AppointmentStatus) => ({ status, appointmentDate: new Date("2026-12-21T00:00:00Z"), endTime: "10:30" });
const at = (time: string) => new Date(`2026-12-${time}:00+07:00`);

test("chưa đến khám: còn hiệu lực đến hết khung giờ, theo giờ Việt Nam", () => {
  assert.equal(activeUntilOf(visit("CONFIRMED")), "2026-12-21T03:30:00.000Z");
  for (const status of ["PENDING_OTP", "PENDING_CONFIRM", "CONFIRMED"] as const) {
    assert.equal(appointmentGroupOf(visit(status), at("21T10:29")), "UPCOMING");
    assert.equal(appointmentGroupOf(visit(status), at("21T10:30")), "OVERDUE");
  }
});

test("đã tiếp nhận hoặc đang khám: còn hiệu lực đến hết ngày khám", () => {
  for (const status of ["CHECKED_IN", "IN_PROGRESS"] as const) {
    assert.equal(appointmentGroupOf(visit(status), at("21T23:59")), "UPCOMING");
    assert.equal(appointmentGroupOf(visit(status), at("22T00:00")), "UNCLOSED");
  }
});

test("lịch đã đóng không phụ thuộc giờ", () => {
  const closed = { COMPLETED: "DONE", RESCHEDULED: "MOVED", NO_SHOW: "NO_SHOW", CANCELLED_BY_PATIENT: "CANCELLED", CANCELLED_BY_DOCTOR: "CANCELLED", CANCELLED_BY_ADMIN: "CANCELLED" } as const;
  for (const [status, group] of Object.entries(closed)) {
    assert.equal(activeUntilOf(visit(status as AppointmentStatus)), null);
    assert.equal(appointmentGroupOf(visit(status as AppointmentStatus), at("01T08:00")), group);
  }
});

test("điều kiện truy vấn lịch quá giờ khớp với cách xếp nhóm", () => {
  const now = at("21T10:30");
  const [before, today] = (pastDueWhere(now).OR ?? []) as { status: { in: AppointmentStatus[] }; appointmentDate: unknown; endTime?: { lte: string } }[];
  assert.deepEqual(before.appointmentDate, { lt: new Date("2026-12-21T00:00:00Z") });
  assert.deepEqual(today.appointmentDate, new Date("2026-12-21T00:00:00Z"));
  assert.deepEqual(today.endTime, { lte: "10:30" });
  for (const status of OPEN_APPOINTMENT_STATUSES) {
    // Trong ngày: chỉ lịch chưa đến khám mới quá giờ; qua ngày thì mọi lịch chưa đóng.
    assert.equal(today.status.in.includes(status), appointmentGroupOf(visit(status), now) !== "UPCOMING");
    assert.equal(before.status.in.includes(status), appointmentGroupOf(visit(status), at("22T00:00")) !== "UPCOMING");
  }
});

test("hồ sơ còn thiếu: chưa có kết luận hoặc còn đơn nháp", () => {
  const record = { diagnosis: null, treatment: " ", prescriptions: [{ status: "ISSUED" }] };
  assert.deepEqual(recordGapsOf(record), ["CONCLUSION"]);
  assert.deepEqual(recordGapsOf({ ...record, treatment: "Nghỉ ngơi" }), []);
  assert.deepEqual(recordGapsOf({ ...record, prescriptions: [{ status: "DRAFT" }] }), ["CONCLUSION", "DRAFT_PRESCRIPTION"]);
});
